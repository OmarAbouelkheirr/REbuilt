import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';

/**
 * A fixed pool of real point lights shared by every lamp, lantern and headlight in the scene.
 *
 * three.js bakes the number of lights into every lit shader, so mounting or unmounting a light
 * recompiles every material in the scene (a multi-second freeze once the camp has a few hundred
 * materials). Light sources here are plain anchors: they never add a light. Each frame the pool
 * gives its lights to the strongest sources near the focus point, and the light count never changes.
 */

/** What a source exposes to its owner: set `intensity` each frame, as on a THREE.PointLight. */
export interface LightHandle {
  intensity: number;
}

interface Source extends LightHandle {
  anchor: THREE.Object3D;
  color: THREE.Color;
  distance: number;
  decay: number;
}

const sources = new Set<Source>();

/** Lights in the pool. Never change this at runtime: it is part of every shader. */
export const LIGHT_POOL_SIZE = 8;
/** Sources fade out of the pool between these distances (m) from the focus point. */
const FADE_NEAR = 46;
const FADE_FAR = 70;

const tmp = new THREE.Vector3();

function visibleInWorld(o: THREE.Object3D | null): boolean {
  for (let n = o; n; n = n.parent) if (!n.visible) return false;
  return true;
}

/** A point-light source that borrows a light from the pool. Drop-in for `<pointLight>`. */
export const PooledLight = forwardRef<
  LightHandle,
  {
    position: [number, number, number];
    color: THREE.ColorRepresentation;
    distance: number;
    decay: number;
    intensity?: number;
  }
>(function PooledLight({ position, color, distance, decay, intensity = 0 }, ref) {
  const anchor = useRef<THREE.Object3D>(null);
  const source = useMemo<Source>(
    () => ({
      intensity,
      anchor: new THREE.Object3D(),
      color: new THREE.Color(color),
      distance,
      decay,
    }),
    // The source record lives as long as the component; props below are synced each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  source.color.set(color);
  source.distance = distance;
  source.decay = decay;
  useImperativeHandle(ref, () => source, [source]);
  useEffect(() => {
    if (anchor.current) source.anchor = anchor.current;
    sources.add(source);
    return () => {
      sources.delete(source);
    };
  }, [source]);
  return <object3D ref={anchor} position={position} />;
});

interface Slot {
  light: THREE.PointLight;
  source: Source | null;
}

/** Mount once inside the Canvas. Owns the scene's only point lights. */
export function LightPool({ focusRef }: { focusRef: React.MutableRefObject<THREE.Vector3> }) {
  const group = useRef<THREE.Group>(null);
  const slots = useMemo<Slot[]>(
    () =>
      Array.from({ length: LIGHT_POOL_SIZE }, () => {
        const light = new THREE.PointLight(0xffffff, 0, 10, 1.5);
        light.castShadow = false;
        return { light, source: null };
      }),
    [],
  );
  const scored = useRef<{ s: Source; score: number; fade: number }[]>([]);

  useFrame(() => {
    const focus = focusRef.current;
    const list = scored.current;
    list.length = 0;
    for (const s of sources) {
      if (s.intensity <= 0.01 || !visibleInWorld(s.anchor)) continue;
      s.anchor.getWorldPosition(tmp);
      const d = Math.hypot(tmp.x - focus.x, tmp.z - focus.z);
      if (d >= FADE_FAR) continue;
      const k = Math.min(1, Math.max(0, (d - FADE_NEAR) / (FADE_FAR - FADE_NEAR)));
      const fade = 1 - k * k * (3 - 2 * k);
      list.push({ s, score: s.intensity * fade, fade });
    }
    list.sort((a, b) => b.score - a.score);
    if (list.length > LIGHT_POOL_SIZE) list.length = LIGHT_POOL_SIZE;

    // Sticky assignment: a source keeps its slot while it stays in the top set.
    const wanted = new Map(list.map((e) => [e.s, e.fade]));
    for (const slot of slots) if (slot.source && !wanted.has(slot.source)) slot.source = null;
    const placed = new Set(slots.map((sl) => sl.source));
    for (const e of list) {
      if (placed.has(e.s)) continue;
      const free = slots.find((sl) => sl.source === null);
      if (!free) break;
      free.source = e.s;
      placed.add(e.s);
    }
    for (const slot of slots) {
      const L = slot.light;
      const s = slot.source;
      if (!s) {
        L.intensity = 0;
        continue;
      }
      s.anchor.getWorldPosition(L.position);
      L.color.copy(s.color);
      L.distance = s.distance;
      L.decay = s.decay;
      L.intensity = s.intensity * (wanted.get(s) ?? 0);
    }
  });

  return (
    <group ref={group}>
      {slots.map((sl, i) => (
        <primitive key={i} object={sl.light} />
      ))}
    </group>
  );
}
