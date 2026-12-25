import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { PerspectiveCamera } from '@react-three/drei';
import * as THREE from 'three';
import { SHARED_SILHOUETTE_MAT } from '../../render/outlines';
import { cartOf, ground, stage } from './director';

const RAD = Math.PI / 180;

/** Critically damped spring: smooth from any state, so skipping ahead mid-move never jerks. */
function damp(cur: number, goal: number, vel: { v: number }, time: number, dt: number): number {
  const omega = 2 / Math.max(0.0001, time);
  const x = omega * dt;
  const exp = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x);
  const change = cur - goal;
  const temp = (vel.v + omega * change) * dt;
  vel.v = (vel.v - omega * temp) * exp;
  return goal + (change + temp) * exp;
}

export function StageCamera({ focusRef }: { focusRef: React.MutableRefObject<THREE.Vector3> }) {
  const cam = useRef<THREE.PerspectiveCamera>(null);
  const cur = useRef({ x: 8, y: 2, z: 0, bearing: 40, pitch: 89, distance: 150, fov: 38, shift: 0 });
  const vel = useRef({
    x: { v: 0 },
    y: { v: 0 },
    z: { v: 0 },
    bearing: { v: 0 },
    pitch: { v: 0 },
    distance: { v: 0 },
    fov: { v: 0 },
    shift: { v: 0 },
  });

  // Ink hulls are tuned for the game's isometric camera; the film and this stage go without them.
  useEffect(() => {
    SHARED_SILHOUETTE_MAT.visible = false;
    return () => {
      SHARED_SILHOUETTE_MAT.visible = true;
    };
  }, []);

  useFrame(({ clock, size }, raw) => {
    const c = cam.current;
    const s = stage.shot;
    if (!c || !s) return;
    const dt = Math.min(raw, 0.05);
    const k = cur.current;
    const v = vel.current;
    let [ax, ah, az] = s.at;
    if (s.follow === 'cart' && stage.world) {
      const cart = cartOf(stage.world);
      ax += cart.x;
      az += cart.z;
      ah += 0;
    }
    const goal = {
      x: ax,
      y: ground(ax, az) + ah,
      z: az,
      bearing: s.bearing + (s.drift ?? 0) * ((performance.now() - stage.shotAt) / 1000),
      pitch: s.pitch,
      distance: s.distance,
      fov: s.fov ?? 38,
      shift: s.shift ?? 0,
    };
    const time = s.time ?? 1.6;
    const keys = Object.keys(goal) as Array<keyof typeof goal>;
    for (const key of keys) {
      if (stage.snap) {
        k[key] = goal[key];
        v[key].v = 0;
      } else k[key] = damp(k[key], goal[key], v[key], time, dt);
    }
    stage.snap = false;

    const b = k.bearing * RAD;
    const p = Math.min(89.4, k.pitch) * RAD;
    const h = Math.cos(p) * k.distance;
    c.position.set(k.x + Math.cos(b) * h, k.y + Math.sin(p) * k.distance, k.z + Math.sin(b) * h);
    c.position.y = Math.max(c.position.y, ground(c.position.x, c.position.z) + 1.4);
    if (stage.shake > 0.001) {
      const t = clock.elapsedTime;
      c.position.x += Math.sin(t * 61) * stage.shake;
      c.position.y += Math.sin(t * 73 + 1) * stage.shake;
      stage.shake *= Math.exp(-dt * 6);
    }
    c.up.set(0, 1, 0);
    c.lookAt(k.x, k.y, k.z);
    c.fov = k.fov;
    // Off-axis framing: the subject moves aside for text without turning the camera.
    c.setViewOffset(size.width, size.height, -k.shift * size.width * 0.8, 0, size.width, size.height);
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    stage.eye.copy(c.position);
    focusRef.current.set(k.x, 0, k.z);
  });

  return <PerspectiveCamera ref={cam} makeDefault fov={38} near={0.8} far={1800} />;
}
