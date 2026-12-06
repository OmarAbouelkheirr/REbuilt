import { describe, expect, it } from 'vitest';
import { FixedTimestepRunner, SimCommandQueue, SimEventBus } from '../../src/sim';

describe('Simulation Core', () => {
  it('advances fixed ticks independently of variable frame deltas', () => {
    const runner = new FixedTimestepRunner({ stepSeconds: 0.05 });
    const ticks: number[] = [];
    const steps = runner.advance(0.125, (tick) => ticks.push(tick));
    expect(steps).toBe(2);
    expect(ticks).toEqual([1, 2]);
    expect(runner.alpha).toBeCloseTo(0.5, 5);
  });

  it('clamps large frame deltas to prevent spiral of death and keeps ticks monotonic', () => {
    const runner = new FixedTimestepRunner({ stepSeconds: 0.05, maxFrameDeltaSeconds: 0.25 });
    const steps = runner.advance(2.0, () => {});
    expect(steps).toBe(5);
    expect(runner.currentTick).toBe(5);
    expect(runner.advance(-0.1, () => {})).toBe(0);
    expect(runner.currentTick).toBe(5);
  });

  it('dispatches deterministic events and drains command queues', () => {
    const bus = new SimEventBus();
    const received: number[] = [];
    const off = bus.on<{ value: number }>('power.changed', (e) => received.push(e.payload.value));
    bus.emit('power.changed', 1, { value: 42 });
    off();
    bus.emit('power.changed', 2, { value: 99 });
    expect(received).toEqual([42]);

    const queue = new SimCommandQueue();
    queue.enqueue({ type: 'build', issuedAtTick: 1, payload: { id: 'hub' } });
    expect(queue.drain()).toHaveLength(1);
    expect(queue.size).toBe(0);
  });
});
