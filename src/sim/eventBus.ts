import type { SimCommand, SimEvent, SimTick } from './types';

export type SimEventListener<TPayload = unknown> = (event: SimEvent<TPayload>) => void;

export class SimEventBus {
  private readonly listeners = new Map<string, Set<SimEventListener>>();

  on<TPayload = unknown>(type: string, listener: SimEventListener<TPayload>): () => void {
    let bucket = this.listeners.get(type);
    if (!bucket) {
      bucket = new Set();
      this.listeners.set(type, bucket);
    }
    bucket.add(listener as SimEventListener);
    return () => {
      bucket.delete(listener as SimEventListener);
    };
  }

  emit<TPayload = unknown>(type: string, tick: SimTick, payload: TPayload): void {
    const bucket = this.listeners.get(type);
    if (!bucket) return;
    const event: SimEvent<TPayload> = { type, tick, payload };
    for (const listener of bucket) {
      listener(event);
    }
  }
}

export class SimCommandQueue {
  private queue: SimCommand[] = [];

  enqueue<TPayload>(command: SimCommand<TPayload>): void {
    this.queue.push(command);
  }

  drain(): SimCommand[] {
    const batch = this.queue;
    this.queue = [];
    return batch;
  }

  get size(): number {
    return this.queue.length;
  }
}
