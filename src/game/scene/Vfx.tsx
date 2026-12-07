import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { FEEDBACK_COLORS } from '../../style/feedbackColors';
import { getPaletteHex } from '../../style/tokens';
import { sampleWorldHeight } from '../../world/mapTerrain';
import type { GameWorld } from '../sim/world';
import { pulseQueue, vfxQueue as queue } from './vfxQueue';

interface Particle {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  max: number;
  color: THREE.Color;
  gravity: number;
}

interface RingWave {
  active: boolean;
  x: number;
  y: number;
  z: number;
  life: number;
  max: number;
  maxRadius: number;
  color: THREE.Color;
}

const MAX = 1100;
const RING_POOL = 6;

const COLORS = {
  dust: new THREE.Color(getPaletteHex('ground-dirt')),
  dust2: new THREE.Color(getPaletteHex('concrete-mid')),
  spark: new THREE.Color(FEEDBACK_COLORS.sparkHot),
  spark2: new THREE.Color(getPaletteHex('safety-amber')),
  cyan: new THREE.Color(getPaletteHex('tech-cyan')),
  teal: new THREE.Color(getPaletteHex('accent-teal')),
  smoke: new THREE.Color(getPaletteHex('concrete-light')),
  white: new THREE.Color(FEEDBACK_COLORS.neutralWhite),
};

/** Pooled 3D particle system + ambient building emitters + expanding pulse rings. */
export function Vfx({ world, reducedMotion }: { world: GameWorld; reducedMotion: boolean }) {
  const ambientTimer = useRef(0);
  const radioTimer = useRef(0);

  const { geom, points, particles } = useMemo(() => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(MAX * 3), 3));
    g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(MAX * 3), 3));
    const mat = new THREE.PointsMaterial({
      size: 0.34,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      depthWrite: false,
      sizeAttenuation: true,
    });
    const p = new THREE.Points(g, mat);
    p.frustumCulled = false;
    p.raycast = () => undefined;
    return { geom: g, points: p, particles: [] as Particle[] };
  }, []);

  const ringMeshes = useRef<Array<THREE.Mesh | null>>([]);
  const ringMats = useRef<Array<THREE.MeshBasicMaterial | null>>([]);
  const waves = useMemo<RingWave[]>(
    () =>
      Array.from({ length: RING_POOL }, () => ({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        life: 0,
        max: 1.4,
        maxRadius: 12,
        color: COLORS.cyan,
      })),
    [],
  );

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);

    // Ambient building emitters (exhaust steam, water mist, workshop weld sparks, comm tower pulse)
    if (!reducedMotion && !world.paused) {
      ambientTimer.current += dt;
      radioTimer.current += dt;
      if (ambientTimer.current >= 0.45) {
        ambientTimer.current = 0;
        const hasWater = world.hasWaterSupply();
        for (const b of world.buildings) {
          if (b.state !== 'operational' || !b.powered) continue;
          if (b.type === 'generator') {
            queue.push({ kind: 'smoke', x: b.x + (Math.random() - 0.5) * 1.6, z: b.z + (Math.random() - 0.5) * 1.6 });
          } else if (b.type === 'water' || (b.type === 'farm' && hasWater)) {
            if (Math.random() < 0.65)
              queue.push({ kind: 'water', x: b.x + (Math.random() - 0.5) * 3, z: b.z + (Math.random() - 0.5) * 2.5 });
          } else if (b.type === 'workshop' && b.workers.length > 0 && Math.random() < 0.4) {
            queue.push({ kind: 'sparks', x: b.x + (Math.random() - 0.5) * 2, z: b.z + (Math.random() - 0.5) * 2 });
          }
        }
      }
      if (radioTimer.current >= 3.2) {
        radioTimer.current = 0;
        for (const b of world.buildings) {
          if (b.type === 'comms' && b.state === 'operational' && b.powered) {
            pulseQueue.push({ x: b.x, z: b.z, color: 'cyan', maxRadius: 16 });
          }
        }
      }
    }

    // Drain particle burst queue
    while (queue.length > 0) {
      const b = queue.shift()!;
      const y = sampleWorldHeight(b.x, b.z);
      const count = reducedMotion
        ? 4
        : b.kind === 'boot'
          ? 120
          : b.kind === 'build'
            ? 60
            : b.kind === 'radio'
              ? 36
              : b.kind === 'sparks'
                ? 22
                : b.kind === 'smoke' || b.kind === 'water'
                  ? 5
                  : 14;
      for (let i = 0; i < count && particles.length < MAX; i++) {
        const a = Math.random() * Math.PI * 2;
        const sp =
          b.kind === 'boot'
            ? 1 + Math.random() * 2
            : b.kind === 'radio'
              ? 5 + Math.random() * 2
              : b.kind === 'sparks'
                ? 2 + Math.random() * 3
                : b.kind === 'smoke'
                  ? 0.25 + Math.random() * 0.35
                  : b.kind === 'water'
                    ? 0.35 + Math.random() * 0.5
                    : 0.6 + Math.random() * 1.4;
        const color =
          b.kind === 'sparks'
            ? Math.random() < 0.5
              ? COLORS.spark
              : COLORS.spark2
            : b.kind === 'boot' || b.kind === 'sparkle' || b.kind === 'radio'
              ? Math.random() < 0.7
                ? COLORS.cyan
                : COLORS.white
              : b.kind === 'water'
                ? Math.random() < 0.6
                  ? COLORS.cyan
                  : COLORS.teal
                : b.kind === 'smoke'
                  ? COLORS.smoke
                  : Math.random() < 0.5
                    ? COLORS.dust
                    : COLORS.dust2;
        const r =
          b.kind === 'build'
            ? 3 + Math.random() * 2
            : b.kind === 'boot'
              ? Math.random() * 6
              : b.kind === 'radio'
                ? 1.2
                : 0.3;
        particles.push({
          x: b.x + Math.cos(a) * r,
          y: y + (b.kind === 'smoke' ? 3.2 : b.kind === 'radio' ? 2.4 : b.kind === 'sparkle' ? 1.2 : 0.6),
          z: b.z + Math.sin(a) * r,
          vx: Math.cos(a) * sp * (b.kind === 'boot' ? 0.2 : 1),
          vy:
            b.kind === 'boot'
              ? 3 + Math.random() * 5
              : b.kind === 'sparks'
                ? 2 + Math.random() * 3
                : b.kind === 'smoke'
                  ? 1.2 + Math.random() * 0.8
                  : b.kind === 'water'
                    ? 0.7 + Math.random() * 0.7
                    : b.kind === 'radio'
                      ? 0.4
                      : 0.8 + Math.random() * 1.2,
          vz: Math.sin(a) * sp * (b.kind === 'boot' ? 0.2 : 1),
          life: 0,
          max:
            b.kind === 'boot'
              ? 2.2
              : b.kind === 'smoke'
                ? 1.8
                : b.kind === 'water'
                  ? 0.9
                  : b.kind === 'radio'
                    ? 1.0
                    : b.kind === 'sparks'
                      ? 0.65
                      : 1.1,
          color,
          gravity:
            b.kind === 'sparks'
              ? 9
              : b.kind === 'boot' || b.kind === 'smoke'
                ? -0.35
                : b.kind === 'radio'
                  ? 0
                  : 1.4,
        });
      }
    }

    // Update particles
    const pos = geom.getAttribute('position') as THREE.BufferAttribute;
    const col = geom.getAttribute('color') as THREE.BufferAttribute;
    let n = 0;
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life += dt;
      if (p.life >= p.max) {
        particles.splice(i, 1);
        continue;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.vx *= 0.97;
      p.vz *= 0.97;
    }
    for (const p of particles) {
      pos.setXYZ(n, p.x, p.y, p.z);
      col.setXYZ(n, p.color.r, p.color.g, p.color.b);
      n += 1;
    }
    geom.setDrawRange(0, n);
    pos.needsUpdate = true;
    col.needsUpdate = true;

    // Drain & animate 3D pulse rings
    while (pulseQueue.length > 0) {
      const req = pulseQueue.shift()!;
      const slot = waves.find((w) => !w.active);
      if (slot) {
        slot.active = true;
        slot.x = req.x;
        slot.y = sampleWorldHeight(req.x, req.z) + 0.18;
        slot.z = req.z;
        slot.life = 0;
        slot.max = reducedMotion ? 0.4 : 1.5;
        slot.maxRadius = req.maxRadius;
        slot.color = req.color === 'amber' ? COLORS.spark2 : COLORS.cyan;
      }
    }
    for (let i = 0; i < RING_POOL; i++) {
      const w = waves[i];
      const mesh = ringMeshes.current[i];
      const mat = ringMats.current[i];
      if (!mesh || !mat) continue;
      if (!w.active) {
        mesh.visible = false;
        continue;
      }
      w.life += dt;
      const t = w.life / w.max;
      if (t >= 1) {
        w.active = false;
        mesh.visible = false;
        continue;
      }
      mesh.visible = true;
      mesh.position.set(w.x, w.y, w.z);
      mesh.scale.setScalar(1.2 + t * w.maxRadius);
      mat.color.copy(w.color);
      mat.opacity = (1 - t) * 0.72;
    }
  });

  return (
    <group>
      <primitive object={points} />
      {waves.map((_, i) => (
        <mesh
          key={i}
          ref={(el) => {
            ringMeshes.current[i] = el;
          }}
          visible={false}
          rotation={[-Math.PI / 2, 0, 0]}
          renderOrder={3}
        >
          <ringGeometry args={[0.88, 1, 48]} />
          <meshBasicMaterial
            ref={(el) => {
              ringMats.current[i] = el;
            }}
            transparent
            opacity={0}
            depthWrite={false}
          />
        </mesh>
      ))}
    </group>
  );
}
