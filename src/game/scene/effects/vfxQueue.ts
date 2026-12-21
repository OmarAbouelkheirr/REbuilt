export type BurstKind = 'dust' | 'sparks' | 'sparkle' | 'boot' | 'build' | 'radio' | 'water' | 'smoke';

export const vfxQueue: Array<{ kind: BurstKind; x: number; z: number }> = [];
export const pulseQueue: Array<{ x: number; z: number; color: 'cyan' | 'amber'; maxRadius: number }> = [];
export const cameraShake = { intensity: 0 };

/** Triggers a crisp damped camera micro-shake on big events (Hub boot, building complete, repair). */
export function shakeCamera(amount = 0.55): void {
  cameraShake.intensity = Math.max(cameraShake.intensity, amount);
}

/** Requests a particle burst at a ground position (called from event handling). */
export function burst(kind: BurstKind, x: number, z: number): void {
  if (vfxQueue.length < 64) vfxQueue.push({ kind, x, z });
}

/** Requests an expanding 3D ground ring (used for Hub boot, radio broadcasts, and building completion). */
export function pulseRing(x: number, z: number, color: 'cyan' | 'amber' = 'cyan', maxRadius = 14): void {
  if (pulseQueue.length < 16) pulseQueue.push({ x, z, color, maxRadius });
}
