import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getPaletteHex, type PaletteToken } from '../../../style/tokens';
import { DISTRICT_COUNT } from '../../cinematic/city';

/** Shared looks for the opening film's city: window light, street lamps and their light pools. */

const col = (t: PaletteToken) => new THREE.Color(getPaletteHex(t));

/** Uniforms shared by one district's window-lit materials. */
export interface DistrictLights {
  lit: { value: number };
  night: { value: number };
}

export function makeDistrictLights(): DistrictLights[] {
  return Array.from({ length: DISTRICT_COUNT }, () => ({ lit: { value: 1 }, night: { value: 0 } }));
}

/** Warm interior light, mixed from palette colours. */
export const WINDOW_WARM = col('safety-amber').lerp(col('concrete-light'), 0.55);

/** A street lamp (pole and arm; the head is separate so it can light up), built once. */
export const LAMP_POLE = (() => {
  const pole = new THREE.CylinderGeometry(0.08, 0.12, 6.4, 8);
  pole.translate(0, 3.2, 0);
  const arm = new THREE.BoxGeometry(1.5, 0.09, 0.09);
  arm.translate(0.7, 6.3, 0);
  return mergeGeometries([pole, arm])!;
})();
export const LAMP_HEAD = (() => {
  const g = new THREE.BoxGeometry(0.7, 0.16, 0.34);
  g.translate(1.35, 6.2, 0);
  return g;
})();
/** Where the lamp's light lands, relative to the lamp's base. */
export const LAMP_REACH = 1.6;

/** A soft round light pool texture for lamps at night. */
export const POOL_TEXTURE = (() => {
  if (typeof document === 'undefined') return null;
  const size = 64;
  const cv = document.createElement('canvas');
  cv.width = size;
  cv.height = size;
  const ctx = cv.getContext('2d')!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.45)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
})();
