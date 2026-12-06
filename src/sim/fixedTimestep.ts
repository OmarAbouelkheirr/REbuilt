import type { SimTick } from './types';

export interface FixedTimestepOptions {
  /** Fixed simulation step in seconds (default 1/20 = 0.05s = 20 Hz RTS tick). */
  stepSeconds?: number;
  /** Maximum frame delta clamped to prevent spiral of death (default 0.25s). */
  maxFrameDeltaSeconds?: number;
}

/**
 * Separates deterministic fixed-timestep simulation ticks from variable rendering frames.
 * Pure TypeScript — zero React or Three.js dependencies.
 */
export class FixedTimestepRunner {
  readonly stepSeconds: number;
  readonly maxFrameDeltaSeconds: number;
  private accumulator = 0;
  private tick: SimTick = 0;

  constructor(options: FixedTimestepOptions = {}) {
    this.stepSeconds = options.stepSeconds ?? 1 / 20;
    this.maxFrameDeltaSeconds = options.maxFrameDeltaSeconds ?? 0.25;
  }

  get currentTick(): SimTick {
    return this.tick;
  }

  /** Interpolation alpha [0, 1) for smooth rendering between ticks. */
  get alpha(): number {
    return this.accumulator / this.stepSeconds;
  }

  /**
   * Advances simulation by zero or more fixed steps and returns the number of ticks executed.
   */
  advance(frameDeltaSeconds: number, onTick: (tick: SimTick, dt: number) => void): number {
    const clamped = Math.max(0, Math.min(frameDeltaSeconds, this.maxFrameDeltaSeconds));
    this.accumulator += clamped;
    let steps = 0;
    while (this.accumulator >= this.stepSeconds) {
      this.tick += 1;
      this.accumulator -= this.stepSeconds;
      onTick(this.tick, this.stepSeconds);
      steps += 1;
    }
    return steps;
  }

  reset(): void {
    this.accumulator = 0;
    this.tick = 0;
  }
}
