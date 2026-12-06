export type EntityId = string;
export type SimTick = number;

export interface SimCommand<TPayload = unknown> {
  readonly type: string;
  readonly issuedAtTick: SimTick;
  readonly payload: TPayload;
}

export interface SimEvent<TPayload = unknown> {
  readonly type: string;
  readonly tick: SimTick;
  readonly payload: TPayload;
}

export interface SimSystem {
  readonly name: string;
  step(tick: SimTick, dtSeconds: number): void;
}
