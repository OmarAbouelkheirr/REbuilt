import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { STYLE_TOKENS } from '../../../style/tokens';
import { sampleWorldHeight } from '../../../world/mapTerrain';
import { useGame } from '../../store';
import { isTypingTarget } from '../sceneUtils';
import { cameraShake } from '../effects/vfxQueue';

const MIN_ZOOM = 9;
const MAX_ZOOM = 44;
/** Unified gameplay zoom (pixels per metre): sweet spot showing buildings & crew clearly with room to pan. */
const DEFAULT_ZOOM = 18;
const DEFAULT_AZIMUTH = (STYLE_TOKENS.camera.azimuthDeg * Math.PI) / 180;
const DRAG_THRESHOLD = 6;
const ELEV = (STYLE_TOKENS.camera.elevationDeg * Math.PI) / 180;
const DIST = 160;
const MAP_PAN_LIMIT = 245;

interface DragState {
  button: number;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  active: boolean;
  rotate: boolean;
}

/**
 * Orthographic isometric RTS camera: WASD / arrows / left-drag / middle-drag / edge scroll to pan,
 * Shift+drag or Q / E to rotate, wheel to zoom toward cursor. Smooth damping on all axes.
 */
export function RtsCamera({ focusRef }: { focusRef: React.MutableRefObject<THREE.Vector3> }) {
  const { camera, gl } = useThree();
  const target = useRef(new THREE.Vector3(-50, 0, 14));
  const targetGoal = useRef(new THREE.Vector3(-50, 0, 14));
  const goal = useRef<THREE.Vector3 | null>(null);
  const goalTs = useRef(0);
  const lastWorld = useRef<unknown>(null);
  const prevCineKind = useRef<string | null>(null);
  const zoom = useRef(DEFAULT_ZOOM);
  const zoomGoal = useRef(DEFAULT_ZOOM);
  const azimuth = useRef(DEFAULT_AZIMUTH);
  const azGoal = useRef(DEFAULT_AZIMUTH);
  const keys = useRef(new Set<string>());
  const drag = useRef<DragState | null>(null);
  const mouse = useRef({ x: 0.5, y: 0.5, inside: false });

  /** Pans targetGoal in screen-aligned ground directions (right, down). */
  function panBy(right: number, down: number) {
    const a = azimuth.current;
    const rx = Math.sin(a);
    const rz = -Math.cos(a);
    const fx = -Math.cos(a);
    const fz = -Math.sin(a);
    targetGoal.current.x += rx * right - fx * down;
    targetGoal.current.z += rz * right - fz * down;
    goal.current = null;
  }

  useEffect(() => {
    const el = gl.domElement;
    const down = (e: KeyboardEvent) => {
      if (isTypingTarget(e.target) || useGame.getState().cinematic) return;
      keys.current.add(e.code);
      if (e.code === 'KeyQ') azGoal.current += Math.PI / 2;
      if (e.code === 'KeyE' && !e.ctrlKey) azGoal.current -= Math.PI / 2;
      if ((e.code === 'Digit0' || e.code === 'Numpad0') && !e.ctrlKey) {
        zoomGoal.current = DEFAULT_ZOOM;
      }
    };
    const up = (e: KeyboardEvent) => keys.current.delete(e.code);
    const blur = () => {
      keys.current.clear();
      drag.current = null;
      el.style.cursor = '';
    };
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      if (useGame.getState().cinematic) return;
      const cam = camera as THREE.OrthographicCamera;
      if (!cam.isOrthographicCamera) return;
      const oldZoom = zoomGoal.current;
      const nextZoom = THREE.MathUtils.clamp(oldZoom * (e.deltaY > 0 ? 0.88 : 1.14), MIN_ZOOM, MAX_ZOOM);
      if (nextZoom !== oldZoom) {
        const r = el.getBoundingClientRect();
        const ndcX = ((e.clientX - r.left) / r.width) * 2 - 1;
        const ndcY = -(((e.clientY - r.top) / r.height) * 2 - 1);
        const halfW = (cam.right - cam.left) / 2;
        const halfH = (cam.top - cam.bottom) / 2;
        const factor = 1 / oldZoom - 1 / nextZoom;
        panBy(ndcX * halfW * factor, (-ndcY * halfH * factor) / Math.sin(ELEV));
        zoomGoal.current = nextZoom;
      }
    };
    const pdown = (e: PointerEvent) => {
      const st = useGame.getState();
      if (st.cinematic) return;
      if (e.button === 1) {
        e.preventDefault();
        drag.current = {
          button: 1,
          startX: e.clientX,
          startY: e.clientY,
          lastX: e.clientX,
          lastY: e.clientY,
          active: true,
          rotate: e.shiftKey,
        };
        el.style.cursor = 'grabbing';
        return;
      }
      if (e.button === 0 && st.settings.leftDragPan && !st.placing) {
        drag.current = {
          button: 0,
          startX: e.clientX,
          startY: e.clientY,
          lastX: e.clientX,
          lastY: e.clientY,
          active: false,
          rotate: e.shiftKey,
        };
      }
    };
    const pmove = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      mouse.current = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, inside: true };
      if (useGame.getState().cinematic) {
        if (drag.current) {
          drag.current = null;
          el.style.cursor = '';
        }
        return;
      }
      const d = drag.current;
      if (!d) return;
      if (!d.active) {
        if (Math.hypot(e.clientX - d.startX, e.clientY - d.startY) < DRAG_THRESHOLD) return;
        d.active = true;
        el.style.cursor = 'grabbing';
      }
      const dx = e.clientX - d.lastX;
      const dy = e.clientY - d.lastY;
      d.lastX = e.clientX;
      d.lastY = e.clientY;
      if (d.rotate || e.shiftKey) {
        azGoal.current -= dx * 0.008;
      } else {
        const scale = 1 / (camera as THREE.OrthographicCamera).zoom;
        panBy(-dx * scale, (-dy * scale) / Math.sin(ELEV));
      }
    };
    const pup = (e: PointerEvent) => {
      if (drag.current && e.button === drag.current.button) {
        drag.current = null;
        el.style.cursor = '';
      }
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
      el.style.cursor = '';
    };
    // panBy only reads refs.
  }, [gl, camera]);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const st = useGame.getState();
    // The opening film and the title backdrop drive their own perspective cameras.
    if (st.cinematic?.kind === 'film') return;
    if (st.screen === 'title' && !st.cinematic) return;
    // Read the live camera: for a frame after a hand-off the default can still be a perspective
    // camera, and writing ortho zoom/framing into it produced NaN matrices.
    if (!(state.camera as THREE.OrthographicCamera).isOrthographicCamera) return;
    const cam = state.camera as THREE.OrthographicCamera;
    // Whenever a new session starts (New Game, Chapter Select, or Load Game), unify zoom, angle & framing.
    if (st.world && st.world !== lastWorld.current) {
      lastWorld.current = st.world;
      const hub = st.world.buildings.find((b) => b.type === 'hub');
      const cx = hub ? (st.world.hero.x + hub.x) * 0.5 : st.world.hero.x;
      const cz = hub ? (st.world.hero.z + hub.z) * 0.5 : st.world.hero.z;
      target.current.set(cx, 0, cz);
      targetGoal.current.set(cx, 0, cz);
      goal.current = null;
      zoom.current = DEFAULT_ZOOM;
      zoomGoal.current = DEFAULT_ZOOM;
      azimuth.current = DEFAULT_AZIMUTH;
      azGoal.current = DEFAULT_AZIMUTH;
      cam.zoom = DEFAULT_ZOOM;
      cam.updateProjectionMatrix();
    }
    const focus = st.cameraFocus;
    if (focus && goalTs.current !== focus.ts) {
      goal.current = new THREE.Vector3(focus.x, 0, focus.z);
      goalTs.current = focus.ts;
    }
    const cine = st.cinematic;
    const cineKind = cine?.kind ?? null;
    // When a cutscene finishes, smoothly return to the unified gameplay zoom.
    if (prevCineKind.current && !cineKind) {
      zoomGoal.current = DEFAULT_ZOOM;
    }
    prevCineKind.current = cineKind;
    if (cine) {
      const t = (performance.now() - cine.started) / 1000;
      const world = st.world;
      if (cine.kind === 'opening' && world) {
        const k = Math.min(1, t / cine.duration);
        const e = k * k * (3 - 2 * k);
        targetGoal.current.set(world.hero.x, 0, world.hero.z);
        target.current.copy(targetGoal.current);
        zoomGoal.current = THREE.MathUtils.lerp(11, DEFAULT_ZOOM, e);
        azGoal.current = DEFAULT_AZIMUTH;
      } else if (cine.kind === 'hub-boot' && world) {
        const hub = world.buildings.find((b) => b.type === 'hub');
        if (hub) goal.current = new THREE.Vector3(hub.x, 0, hub.z);
        zoomGoal.current = 21;
        azGoal.current = azimuth.current;
      }
    }
    const speed = (48 / cam.zoom) * 10 * dt;
    let right = 0;
    let down = 0;
    const k = keys.current;
    const driving = Boolean(!cine && st.world?.rover.mounted && st.screen === 'game' && st.panel !== 'pause');
    if (st.world) {
      if (driving) {
        // Screen-aligned WASD: W = up on screen, S = down, A = left, D = right (matches isometric camera azimuth!)
        const inRight =
          (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0);
        const inDown =
          (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) - (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0);
        if (inRight !== 0 || inDown !== 0) {
          const a = azimuth.current;
          const rx = Math.sin(a);
          const rz = -Math.cos(a);
          const fx = -Math.cos(a);
          const fz = -Math.sin(a);
          const wx = rx * inRight - fx * inDown;
          const wz = rz * inRight - fz * inDown;
          const len = Math.hypot(wx, wz) || 1;
          st.world.roverInput.x = wx / len;
          st.world.roverInput.z = wz / len;
        } else {
          st.world.roverInput.x = 0;
          st.world.roverInput.z = 0;
        }
        st.world.roverInput.boost = k.has('ShiftLeft') || k.has('ShiftRight');
        // Smoothly follow the Scout Buggy when driving unless user is actively dragging camera
        if (!drag.current) {
          const followRate = st.world.roverInput.boost ? 11 : 7;
          const follow = st.settings.reducedMotion ? 1 : Math.min(1, dt * followRate);
          targetGoal.current.x += (st.world.rover.x - targetGoal.current.x) * follow;
          targetGoal.current.z += (st.world.rover.z - targetGoal.current.z) * follow;
        }
      } else {
        st.world.roverInput.x = 0;
        st.world.roverInput.z = 0;
        st.world.roverInput.boost = false;
      }
    }
    const canExplore = st.screen === 'game' || st.screen === 'journey';
    if (!cine && canExplore) {
      const zoomIn = k.has('Equal') || k.has('NumpadAdd') || k.has('KeyZ') || k.has('PageUp');
      const zoomOut =
        k.has('Minus') || k.has('NumpadSubtract') || (!driving && k.has('KeyX')) || k.has('PageDown');
      if (zoomIn) {
        zoomGoal.current = THREE.MathUtils.clamp(zoomGoal.current * Math.pow(2.2, dt), MIN_ZOOM, MAX_ZOOM);
      }
      if (zoomOut) {
        zoomGoal.current = THREE.MathUtils.clamp(zoomGoal.current * Math.pow(0.45, dt), MIN_ZOOM, MAX_ZOOM);
      }
    }
    if (!cine && !driving && canExplore) {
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
    if (right !== 0 || down !== 0) panBy(right, down / Math.sin(ELEV));
    if (goal.current) {
      const g = goal.current;
      const f = st.settings.reducedMotion ? 1 : Math.min(1, dt * 6);
      targetGoal.current.x += (g.x - targetGoal.current.x) * f;
      targetGoal.current.z += (g.z - targetGoal.current.z) * f;
      if (Math.hypot(g.x - targetGoal.current.x, g.z - targetGoal.current.z) < 0.05) goal.current = null;
    }
    targetGoal.current.x = THREE.MathUtils.clamp(targetGoal.current.x, -MAP_PAN_LIMIT, MAP_PAN_LIMIT);
    targetGoal.current.z = THREE.MathUtils.clamp(targetGoal.current.z, -MAP_PAN_LIMIT, MAP_PAN_LIMIT);
    const panDamp = st.settings.reducedMotion ? 1 : Math.min(1, dt * 12);
    target.current.x += (targetGoal.current.x - target.current.x) * panDamp;
    target.current.z += (targetGoal.current.z - target.current.z) * panDamp;
    zoom.current += (zoomGoal.current - zoom.current) * Math.min(1, dt * 10);
    azimuth.current += (azGoal.current - azimuth.current) * Math.min(1, dt * 8);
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
