import * as THREE from 'three';
import { STYLE_TOKENS } from '../style/tokens';
import type { CameraPreset } from '../previewer/types';

export interface CameraFraming {
  position: THREE.Vector3;
  target: THREE.Vector3;
  zoom: number;
}

const PRESET_AZIMUTH_DEG: Record<CameraPreset, number> = {
  'iso-fr': 45,
  'iso-fl': 135,
  'iso-bl': 225,
  'iso-br': 315,
  top: 45,
};

/**
 * Computes an orthographic isometric RTS camera position, target, and zoom that frames
 * the given world-space bounding box cleanly inside the viewport.
 */
export function computeIsometricFraming(
  bounds: THREE.Box3,
  viewportWidth: number,
  viewportHeight: number,
  preset: CameraPreset = 'iso-fr',
  fillRatio = 0.52,
): CameraFraming {
  const center = new THREE.Vector3();
  const size = new THREE.Vector3();
  if (bounds.isEmpty()) {
    center.set(0, 0.5, 0);
    size.set(2, 2, 2);
  } else {
    bounds.getCenter(center);
    bounds.getSize(size);
  }

  const dist = STYLE_TOKENS.camera.defaultDistance;
  const elevDeg = preset === 'top' ? 89.5 : STYLE_TOKENS.camera.elevationDeg;
  const azimRad = (PRESET_AZIMUTH_DEG[preset] * Math.PI) / 180;
  const elevRad = (elevDeg * Math.PI) / 180;

  const horiz = dist * Math.cos(elevRad);
  const offset = new THREE.Vector3(
    horiz * Math.cos(azimRad),
    dist * Math.sin(elevRad),
    horiz * Math.sin(azimRad),
  );
  const position = center.clone().add(offset);

  // Project bounding sphere radius onto the orthographic viewport to compute exact zoom.
  const radius = Math.max(0.45, size.length() * 0.5);
  const minViewportPx = Math.max(200, Math.min(viewportWidth, viewportHeight));
  const rawZoom = (minViewportPx * fillRatio) / (radius * 2.15);
  const zoom = THREE.MathUtils.clamp(rawZoom, STYLE_TOKENS.camera.minZoom, STYLE_TOKENS.camera.maxZoom);

  return { position, target: center, zoom };
}
