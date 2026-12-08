import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { STYLE_TOKENS } from '../../style/tokens';
import { sampleWorldHeight } from '../../world/mapTerrain';
import { useGame } from '../store';
import { isTypingTarget } from './sceneUtils';
import { cameraShake } from './vfxQueue';

const MIN_ZOOM = 7;
const MAX_ZOOM = 60;
const ELEV = (STYLE_TOKENS.camera.elevationDeg * Math.PI) / 180;
const DIST = 160;

/**
 * Orthographic isometric RTS camera: WASD / arrows / edge scroll to pan, middle-drag to pan,
 * wheel to zoom, Q / E to rotate in 90° steps. Follows focus requests and cinematics.
 */
export function RtsCamera({ focusRef }: { focusRef: React.MutableRefObject<THREE.Vector3> }) {
  const { camera, gl } = useThree();
  const target = useRef(new THREE.Vector3(-50, 0, 14));
  const goal = useRef<THREE.Vector3 | null>(null);
  const goalTs = useRef(0);
  const zoom = useRef(20);
  const zoomGoal = useRef(20);
  const azimuth = useRef((STYLE_TOKENS.camera.azimuthDeg * Math.PI) / 180);
  const azGoal = useRef(azimuth.current);
  const keys = useRef(new Set<string>());
  const drag = useRef<{ x: number; y: number } | null>(null);
  const mouse = useRef({ x: 0.5, y: 0.5, inside: false });

  useEffect(() => {
    const el = gl.domElement;
    const down = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target)) return;
      keys.current.add(e.code);
      if (e.code === 'KeyQ') azGoal.current += Math.PI / 2;
      if (e.code === 'KeyE' && !e.ctrlKey) azGoal.current -= Math.PI / 2;
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.code);
    const blur = () => keys.current.clear();
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomGoal.current = THREE.MathUtils.clamp(
        zoomGoal.current * (e.deltaY > 0 ? 0.88 : 1.14),
        MIN_ZOOM,
        MAX_ZOOM,
      );
    };
    const pdown = (e: PointerEvent) => {
      if (e.button === 1) {
        e.preventDefault();
        drag.current = { x: e.clientX, y: e.clientY };
      }
    };
    const pmove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      mouse.current = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, inside: true };
      if (drag.current) {
        const dx = e.clientX - drag.current.x;
        const dy = e.clientY - drag.current.y;
        drag.current = { x: e.clientX, y: e.clientY };
        const scale = 1 / (camera as THREE.OrthographicCamera).zoom;
        panBy(-dx * scale, (-dy * scale) / Math.sin(ELEV));
      }
    };
    const pup = (e: PointerEvent) => {
      if (e.button === 1) drag.current = null;
    };
    const leave = () => {
      mouse.current.inside = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', blur);
    el.addEventListener('wheel', wheel, { passive: false });
    el.addEventListener('pointerdown', pdown);
    window.addEventListener('pointermove', pmove);
    window.addEventListener('pointerup', pup);
    el.addEventListener('pointerleave', leave);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', blur);
      el.removeEventListener('wheel', wheel);
      el.removeEventListener('pointerdown', pdown);
      window.removeEventListener('pointermove', pmove);
      window.removeEventListener('pointerup', pup);
      el.removeEventListener('pointerleave', leave);
    };
    // panBy only reads refs.
  }, [gl, camera]);

  /** Pans in screen-aligned ground directions (right, down). */
  function panBy(right: number, down: number) {
    const a = azimuth.current;
    // Camera looks along -offset: screen right on the ground is (sin a, -cos a), forward is (-cos a, -sin a).
    const rx = Math.sin(a);
    const rz = -Math.cos(a);
    const fx = -Math.cos(a);
    const fz = -Math.sin(a);
    target.current.x += rx * right - fx * down;
    target.current.z += rz * right - fz * down;
    goal.current = null;
  }

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const st = useGame.getState();
    const cam = camera as THREE.OrthographicCamera;
    // Focus requests (Show me, F key, objectives) and cinematics.
    const focus = st.cameraFocus;
    if (focus && goalTs.current !== focus.ts) {
      goal.current = new THREE.Vector3(focus.x, 0, focus.z);
      goalTs.current = focus.ts;
    }
    const cine = st.cinematic;
    if (cine) {
      const t = (performance.now() - cine.started) / 1000;
      const world = st.world;
      if (cine.kind === 'opening' && world) {
        const k = Math.min(1, t / cine.duration);
        const e = k * k * (3 - 2 * k);
        target.current.set(
          THREE.MathUtils.lerp(-10, world.hero.x, e),
          0,
          THREE.MathUtils.lerp(-6, world.hero.z, e),
        );
        zoomGoal.current = THREE.MathUtils.lerp(9, 20, e);
        azGoal.current = azimuth.current;
      } else if (cine.kind === 'hub-boot' && world) {
        const hub = world.buildings.find((b) => b.type === 'hub');
        if (hub) goal.current = new THREE.Vector3(hub.x, 0, hub.z);
        zoomGoal.current = 22 + Math.min(1, t / cine.duration) * 6;
        azGoal.current += dt * 0.08 * (st.settings.reducedMotion ? 0 : 1);
      }
    }
    // Keyboard and edge panning.
    const speed = (60 / cam.zoom) * 9 * dt;
    let right = 0;
    let down = 0;
    const k = keys.current;
    if (!cine) {
      if (k.has('KeyD') || k.has('ArrowRight')) right += speed;
      if (k.has('KeyA') || k.has('ArrowLeft')) right -= speed;
      if (k.has('KeyS') || k.has('ArrowDown')) down += speed;
      if (k.has('KeyW') || k.has('ArrowUp')) down -= speed;
      if (st.settings.edgeScroll && mouse.current.inside) {
        const m = 0.02;
        if (mouse.current.x < m) right -= speed;
        if (mouse.current.x > 1 - m) right += speed;
        if (mouse.current.y < m) down -= speed;
        if (mouse.current.y > 1 - m) down += speed;
      }
    }
    if (right !== 0 || down !== 0) panBy(right, down * 1.4);
    if (goal.current) {
      const g = goal.current;
      const f = st.settings.reducedMotion ? 1 : Math.min(1, dt * 4);
      target.current.x += (g.x - target.current.x) * f;
      target.current.z += (g.z - target.current.z) * f;
      if (Math.hypot(g.x - target.current.x, g.z - target.current.z) < 0.05) goal.current = null;
    }
    target.current.x = THREE.MathUtils.clamp(target.current.x, -170, 170);
    target.current.z = THREE.MathUtils.clamp(target.current.z, -170, 170);
    zoom.current += (zoomGoal.current - zoom.current) * Math.min(1, dt * 8);
    azimuth.current += (azGoal.current - azimuth.current) * Math.min(1, dt * 6);
    const ty = sampleWorldHeight(target.current.x, target.current.z);
    let sx = 0;
    let sz = 0;
    if (cameraShake.intensity > 0.005) {
      if (!st.settings.reducedMotion) {
        sx = (Math.random() - 0.5) * cameraShake.intensity;
        sz = (Math.random() - 0.5) * cameraShake.intensity;
      }
      cameraShake.intensity *= Math.exp(-dt * 9);
    } else {
      cameraShake.intensity = 0;
    }
    const a = azimuth.current;
    const horiz = DIST * Math.cos(ELEV);
    cam.position.set(
      target.current.x + sx + horiz * Math.cos(a),
      ty + DIST * Math.sin(ELEV),
      target.current.z + sz + horiz * Math.sin(a),
    );
    cam.lookAt(target.current.x + sx, ty, target.current.z + sz);
    if (Math.abs(cam.zoom - zoom.current) > 0.001) {
      cam.zoom = zoom.current;
      cam.updateProjectionMatrix();
    }
    focusRef.current.set(target.current.x, ty, target.current.z);
  });

  return null;
}
