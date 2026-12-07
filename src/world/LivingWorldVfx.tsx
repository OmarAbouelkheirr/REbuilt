import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { LivingWorldSim } from '../sim/sandboxWorld';
import { sampleWorldHeight } from './mapTerrain';
import { getPaletteHex } from '../style/tokens';
import { FEEDBACK_COLORS } from '../style/feedbackColors';

interface SharedVfxResources {
  particleGeo: THREE.IcosahedronGeometry;
  particleMat: THREE.MeshBasicMaterial;
  floodPoolTex: THREE.CanvasTexture;
  floodPoolGeo: THREE.CircleGeometry;
  ringGeo: THREE.RingGeometry;
}

let cachedVfxResources: SharedVfxResources | null = null;

function getSharedVfxResources(): SharedVfxResources {
  if (cachedVfxResources) return cachedVfxResources;
  const particleGeo = new THREE.IcosahedronGeometry(0.42, 1);
  const particleMat = new THREE.MeshBasicMaterial({
    color: FEEDBACK_COLORS.neutralWhite,
    transparent: true,
    opacity: 0.56,
    depthWrite: false,
  });
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
    grad.addColorStop(0, 'rgba(255, 224, 150, 0.52)');
    grad.addColorStop(0.55, 'rgba(255, 198, 110, 0.22)');
    grad.addColorStop(1, 'rgba(255, 198, 110, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
  }
  const floodPoolTex = new THREE.CanvasTexture(canvas);
  floodPoolTex.colorSpace = THREE.SRGBColorSpace;
  const floodPoolGeo = new THREE.CircleGeometry(7.2, 24);
  floodPoolGeo.rotateX(-Math.PI / 2);
  const ringGeo = new THREE.RingGeometry(0.76, 1.0, 28);
  ringGeo.rotateX(-Math.PI / 2);
  cachedVfxResources = { particleGeo, particleMat, floodPoolTex, floodPoolGeo, ringGeo };
  return cachedVfxResources;
}

interface Particle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  sizeStart: number;
  sizeEnd: number;
  color: THREE.Color;
}

const MAX_PARTICLES = 240;
const COLOR_SMOKE = new THREE.Color(getPaletteHex('concrete-mid'));
const COLOR_SPARK = new THREE.Color(FEEDBACK_COLORS.sparkHot);
const COLOR_HOLO = new THREE.Color(getPaletteHex('tech-cyan'));
const COLOR_DUST = new THREE.Color(getPaletteHex('ground-dirt'));

export interface WaypointPulse {
  x: number;
  y: number;
  z: number;
  createdAt: number;
  color: string;
}

export interface SelectedVfxTarget {
  kind: 'unit' | 'vehicle' | 'building' | 'prop';
  id: string;
}

/**
 * Single-draw-call pooled InstancedMesh particle & ground pulse system for REBOOT's
 * Living World (generator exhaust smoke, repair sparks, holographic pulses, and dust).
 */
export function LivingWorldVfx({
  sim,
  pulsesRef,
  selected,
  maxParticles = MAX_PARTICLES,
}: {
  sim: LivingWorldSim;
  pulsesRef: React.MutableRefObject<WaypointPulse[]>;
  selected: SelectedVfxTarget | null;
  maxParticles?: number;
}) {
  const particleLimit = Math.min(MAX_PARTICLES, Math.max(16, maxParticles));
  const particleMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const pulseRingRef = useRef<THREE.Mesh | null>(null);
  const selectRingRef = useRef<THREE.Mesh | null>(null);
  const pathGroupRef = useRef<THREE.Group | null>(null);
  const pathLineRef = useRef<THREE.Line | null>(null);
  const light1Ref = useRef<THREE.Mesh | null>(null);
  const light2Ref = useRef<THREE.Mesh | null>(null);
  const spawnClock = useRef(0);
  const nextIdx = useRef(0);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const { particleGeo, particleMat, floodPoolTex, floodPoolGeo, ringGeo } = getSharedVfxResources();

  const particles = useMemo<Particle[]>(() => {
    const arr: Particle[] = [];
    for (let i = 0; i < MAX_PARTICLES; i++) {
      arr.push({
        active: false,
        x: 0,
        y: -50,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        life: 0,
        maxLife: 1,
        sizeStart: 0.2,
        sizeEnd: 0.4,
        color: COLOR_SMOKE.clone(),
      });
    }
    return arr;
  }, []);

  useLayoutEffect(() => {
    const grp = pathGroupRef.current;
    if (!grp) return;
    const geom = new THREE.BufferGeometry();
    const coords = new Float32Array(128 * 3);
    geom.setAttribute('position', new THREE.BufferAttribute(coords, 3));
    geom.setDrawRange(0, 0);
    const mat = new THREE.LineBasicMaterial({ color: getPaletteHex('tech-cyan'), transparent: true, opacity: 0.78 });
    const line = new THREE.Line(geom, mat);
    line.visible = false;
    grp.add(line);
    pathLineRef.current = line;
    return () => {
      pathLineRef.current = null;
      grp.remove(line);
      geom.dispose();
      mat.dispose();
    };
  }, []);

  const emitParticle = (
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    maxLife: number,
    sizeStart: number,
    sizeEnd: number,
    color: THREE.Color,
  ) => {
    const p = particles[nextIdx.current % particleLimit];
    nextIdx.current = (nextIdx.current + 1) % particleLimit;
    p.active = true;
    p.x = x;
    p.y = y;
    p.z = z;
    p.vx = vx;
    p.vy = vy;
    p.vz = vz;
    p.life = 0;
    p.maxLife = maxLife;
    p.sizeStart = sizeStart;
    p.sizeEnd = sizeEnd;
    p.color.copy(color);
  };

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    spawnClock.current += dt;

    // Emit ambient smoke, repair sparks, holo motes, and vehicle dust at steady staggered rates
    if (!sim.paused && spawnClock.current >= 0.08) {
      spawnClock.current = 0;

      for (const b of sim.buildings) {
        if (b.state === 'standby') continue;
        const baseY = sampleWorldHeight(b.x, b.z);
        if (b.vfxKind === 'smoke' && Math.random() < 0.75) {
          emitParticle(
            b.x - 0.8 + (Math.random() - 0.5) * 0.4,
            baseY + 5.9,
            b.z + 0.5 + (Math.random() - 0.5) * 0.4,
            0.35 + (Math.random() - 0.5) * 0.25,
            1.4 + Math.random() * 0.5,
            0.25 + (Math.random() - 0.5) * 0.25,
            1.7,
            0.38,
            1.05,
            COLOR_SMOKE,
          );
        } else if (
          b.vfxKind === 'sparks' &&
          (b.pulseTimer > 0 || b.state === 'constructing') &&
          Math.random() < 0.45
        ) {
          emitParticle(
            b.x + (Math.random() - 0.5) * 1.4,
            baseY + 1.6,
            b.z + (Math.random() - 0.5) * 1.4,
            (Math.random() - 0.5) * 2.2,
            1.6 + Math.random() * 1.5,
            (Math.random() - 0.5) * 2.2,
            0.55,
            0.14,
            0.03,
            COLOR_SPARK,
          );
        } else if (b.vfxKind === 'hologram' && b.pulseTimer > 0) {
          emitParticle(
            b.x + (Math.random() - 0.5) * 2.4,
            baseY + 2.5,
            b.z + (Math.random() - 0.5) * 2.4,
            0,
            2.2,
            0,
            1.1,
            0.22,
            0.06,
            COLOR_HOLO,
          );
        }
      }

      for (const u of sim.units) {
        if (u.activeVfx === 'sparks' && Math.random() < 0.45) {
          const gy = sampleWorldHeight(u.x, u.z);
          emitParticle(
            u.x + Math.sin(u.yaw) * 0.5,
            gy + 0.85,
            u.z + Math.cos(u.yaw) * 0.5,
            (Math.random() - 0.5) * 2.4,
            1.8 + Math.random(),
            (Math.random() - 0.5) * 2.4,
            0.48,
            0.11,
            0.02,
            COLOR_SPARK,
          );
        } else if (u.activeVfx === 'hologram' && Math.random() < 0.22) {
          const gy = sampleWorldHeight(u.x, u.z);
          emitParticle(
            u.x + Math.sin(u.yaw) * 0.6,
            gy + 1.15,
            u.z + Math.cos(u.yaw) * 0.6,
            (Math.random() - 0.5) * 0.2,
            0.85,
            (Math.random() - 0.5) * 0.2,
            0.9,
            0.12,
            0.03,
            COLOR_HOLO,
          );
        } else if (u.isRunning && u.speed > 2.4 && Math.random() < 0.25) {
          const gy = sampleWorldHeight(u.x, u.z);
          emitParticle(
            u.x - Math.sin(u.yaw) * 0.35,
            gy + 0.14,
            u.z - Math.cos(u.yaw) * 0.35,
            (Math.random() - 0.5) * 0.4,
            0.35,
            (Math.random() - 0.5) * 0.4,
            0.65,
            0.18,
            0.35,
            COLOR_DUST,
          );
        }
      }

      for (const v of sim.vehicles) {
        if (v.speed > 2.2 && Math.random() < 0.55) {
          const gy = sampleWorldHeight(v.x, v.z);
          emitParticle(
            v.x - Math.sin(v.yaw) * 1.6 + (Math.random() - 0.5) * 0.6,
            gy + 0.16,
            v.z - Math.cos(v.yaw) * 1.6 + (Math.random() - 0.5) * 0.6,
            (Math.random() - 0.5) * 0.4,
            0.42,
            (Math.random() - 0.5) * 0.4,
            0.75,
            0.16,
            0.42,
            COLOR_DUST,
          );
        }
      }
    }

    const inst = particleMeshRef.current;
    if (inst) {
      let writeIdx = 0;
      for (let i = 0; i < particleLimit; i++) {
        const p = particles[i];
        if (!p.active) continue;
        p.life += dt;
        if (p.life >= p.maxLife) {
          p.active = false;
          continue;
        }
        const t = p.life / p.maxLife;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        if (p.color === COLOR_SPARK) p.vy -= 5.2 * dt;
        const size = THREE.MathUtils.lerp(p.sizeStart, p.sizeEnd, t) * (1 - t * 0.35);
        dummy.position.set(p.x, p.y, p.z);
        dummy.rotation.set(p.life * 1.5, p.life * 2.1, 0);
        dummy.scale.setScalar(Math.max(0.01, size));
        dummy.updateMatrix();
        inst.setMatrixAt(writeIdx, dummy.matrix);
        inst.setColorAt(writeIdx, p.color);
        writeIdx++;
      }
      inst.count = writeIdx;
      if (writeIdx > 0) {
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
      }
    }

    // Resolve live selection target in useFrame so zero React renders are needed during movement
    let selPos: { x: number; y: number; z: number } | null = null;
    let selRadius = 1.0;
    let selColor = getPaletteHex('tech-cyan');
    let selPath: Array<{ x: number; z: number }> = [];
    if (selected?.kind === 'unit') {
      const u = sim.getUnit(selected.id);
      if (u) {
        selPos = { x: u.x, y: sampleWorldHeight(u.x, u.z), z: u.z };
        selRadius = 0.85;
        selColor = u.id === 'hero-1' ? getPaletteHex('tech-cyan') : getPaletteHex('safety-amber');
        selPath = u.path;
      }
    } else if (selected?.kind === 'vehicle') {
      const v = sim.getVehicle(selected.id);
      if (v) {
        selPos = { x: v.x, y: sampleWorldHeight(v.x, v.z), z: v.z };
        selRadius = v.assetId === 'p3-utility-truck' ? 2.4 : 1.7;
        selColor = getPaletteHex('safety-amber');
        selPath = v.path;
      }
    } else if (selected?.kind === 'building') {
      const b = sim.getBuilding(selected.id);
      if (b) {
        selPos = { x: b.x, y: sampleWorldHeight(b.x, b.z), z: b.z };
        selRadius = Math.max(b.padW, b.padD) * 0.56;
        selColor = b.state === 'operational' ? getPaletteHex('tech-cyan') : getPaletteHex('safety-amber');
      }
    } else if (selected?.kind === 'prop') {
      const p = sim.getProp(selected.id);
      if (p) {
        selPos = { x: p.x, y: sampleWorldHeight(p.x, p.z), z: p.z };
        selRadius = 0.95;
        selColor = getPaletteHex('tech-cyan');
      }
    }

    // Update pulsing selection ring directly
    if (selectRingRef.current) {
      if (selPos) {
        const pulse = 1 + Math.sin(state.clock.elapsedTime * 4.0) * 0.05;
        selectRingRef.current.visible = true;
        selectRingRef.current.position.set(selPos.x, selPos.y + 0.14, selPos.z);
        selectRingRef.current.scale.setScalar(selRadius * pulse);
        (selectRingRef.current.material as THREE.MeshBasicMaterial).color.set(selColor);
      } else {
        selectRingRef.current.visible = false;
      }
    }

    // Sync toggleable floodlight warm ground pool visibility in useFrame (0 dynamic light shader overhead)
    const flood1 = sim.getProp('prop-tool-flood-1');
    const flood2 = sim.getProp('prop-tool-flood-2');
    if (light1Ref.current) light1Ref.current.visible = Boolean(flood1?.active);
    if (light2Ref.current) light2Ref.current.visible = Boolean(flood2?.active);

    // Update latest click waypoint ring pulse
    const pulseMesh = pulseRingRef.current;
    if (pulseMesh) {
      const now = performance.now();
      for (const p of pulsesRef.current) {
        if (p.createdAt < 0) p.createdAt = now;
      }
      while (pulsesRef.current.length > 0 && now - pulsesRef.current[0].createdAt > 900) {
        pulsesRef.current.shift();
      }
      const latest = pulsesRef.current[pulsesRef.current.length - 1];
      if (latest) {
        const age = (now - latest.createdAt) / 900;
        pulseMesh.visible = true;
        pulseMesh.position.set(latest.x, latest.y + 0.12, latest.z);
        pulseMesh.scale.setScalar(0.5 + age * 1.6);
        (pulseMesh.material as THREE.MeshBasicMaterial).color.set(latest.color);
        (pulseMesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.9 * (1 - age));
      } else {
        pulseMesh.visible = false;
      }
    }

    // Update active navigation path spline without per-frame Vector3 heap allocations
    const activePathLine = pathLineRef.current;
    if (activePathLine) {
      if (selPos && selPath.length > 0) {
        const posAttr = activePathLine.geometry.getAttribute('position') as THREE.BufferAttribute;
        const count = Math.min(127, selPath.length + 1);
        posAttr.setXYZ(0, selPos.x, selPos.y + 0.16, selPos.z);
        for (let i = 0; i < count - 1; i++) {
          const wp = selPath[i];
          posAttr.setXYZ(i + 1, wp.x, sampleWorldHeight(wp.x, wp.z) + 0.18, wp.z);
        }
        posAttr.needsUpdate = true;
        activePathLine.geometry.setDrawRange(0, count);
        activePathLine.visible = true;
      } else {
        activePathLine.visible = false;
      }
    }
  });

  // Two toggleable warm worklight PointLights at Central Valley floodlights
  const flood1 = sim.getProp('prop-tool-flood-1');
  const flood2 = sim.getProp('prop-tool-flood-2');

  return (
    <group name="living_world_vfx">
      <instancedMesh
        ref={particleMeshRef}
        args={[particleGeo, particleMat, MAX_PARTICLES]}
        frustumCulled={false}
      />
      <mesh ref={selectRingRef} geometry={ringGeo} visible={false}>
        <meshBasicMaterial color={getPaletteHex('tech-cyan')} transparent opacity={0.88} />
      </mesh>
      <mesh ref={pulseRingRef} geometry={ringGeo} visible={false}>
        <meshBasicMaterial color={getPaletteHex('tech-cyan')} transparent opacity={0.85} />
      </mesh>
      <group ref={pathGroupRef} name="living_world_path_line" />
      {flood1 && (
        <mesh
          ref={light1Ref}
          geometry={floodPoolGeo}
          position={[flood1.x, sampleWorldHeight(flood1.x, flood1.z) + 0.09, flood1.z]}
          visible={flood1.active}
        >
          <meshBasicMaterial
            map={floodPoolTex}
            transparent
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      )}
      {flood2 && (
        <mesh
          ref={light2Ref}
          geometry={floodPoolGeo}
          position={[flood2.x, sampleWorldHeight(flood2.x, flood2.z) + 0.09, flood2.z]}
          visible={flood2.active}
        >
          <meshBasicMaterial
            map={floodPoolTex}
            transparent
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      )}
    </group>
  );
}
