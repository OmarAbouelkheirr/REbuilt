import * as THREE from 'three';

/**
 * Bridge between the 3D canvas and the DOM label layer: the canvas publishes its camera every
 * frame and runs the registered updaters, which position screen-space labels over world points.
 */
export const labelView = {
  camera: null as THREE.Camera | null,
  width: 1,
  height: 1,
  updaters: new Set<() => void>(),
};

const tmp = new THREE.Vector3();

/** Projects a world point to CSS pixels in the canvas. Returns null when behind the camera. */
export function projectToScreen(x: number, y: number, z: number): { x: number; y: number } | null {
  const cam = labelView.camera;
  if (!cam) return null;
  tmp.set(x, y, z).project(cam);
  if (tmp.z > 1 || tmp.z < -1) return null;
  return { x: (tmp.x * 0.5 + 0.5) * labelView.width, y: (-tmp.y * 0.5 + 0.5) * labelView.height };
}
