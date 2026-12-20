import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AssistantBridge,
  PROTOCOL_VERSION,
  type WebSocketLike,
} from '../../src/game/assistant/assistantBridge';
import { getOrCreatePlayerId, type PlayerIdStorage } from '../../src/game/assistant/profile';
import { CampaignDirector } from '../../src/game/content/missions';
import { createCampaignWorld } from '../../src/game/content/scenario';
import { buildTerrainOracle } from '../../src/game/terrain';

class FakeSocket implements WebSocketLike {
  readyState = 0;
  sent: Array<Record<string, unknown>> = [];
  onopen: ((ev: unknown) => void) | null = null;
  onclose: ((ev: unknown) => void) | null = null;
  onerror: ((ev: unknown) => void) | null = null;
  onmessage: ((ev: { data: unknown }) => void) | null = null;

  open(): void {
    this.readyState = 1;
    this.onopen?.({});
  }

  send(data: string): void {
    this.sent.push(JSON.parse(data) as Record<string, unknown>);
  }

  receive(msg: Record<string, unknown>): void {
    this.onmessage?.({ data: JSON.stringify(msg) });
  }

  close(): void {
    this.readyState = 3;
    this.onclose?.({});
  }
}

function makeWorldState() {
  const world = createCampaignWorld(buildTerrainOracle());
  const director = new CampaignDirector();
  world.director = director;
  world.tick();
  return { world, director, terminalMachineId: null, terminalBuildingId: null, ordersOpen: false };
}

describe('AssistantBridge', () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it('sends hello on open, executes tool_request, streams deltas, and handles assistant_reset', () => {
    const sockets: FakeSocket[] = [];
    const state = makeWorldState();
    const bridge = new AssistantBridge({
      url: 'ws://test/ws',
      sessionId: 'sess-fixed',
      getState: () => state,
      createSocket: () => {
        const s = new FakeSocket();
        sockets.push(s);
        return s;
      },
    });

    bridge.connect();
    expect(bridge.getSnapshot().status).toBe('connecting');

    sockets[0].open();
    expect(bridge.getSnapshot().status).toBe('connected');
    expect(sockets[0].sent[0]).toEqual({
      type: 'hello',
      session_id: 'sess-fixed',
      locale: 'en',
      protocol_version: PROTOCOL_VERSION,
      player_id: getOrCreatePlayerId(),
    });

    state.world.hero.carrying = { kind: 'materials', amount: 2 };
    state.world.hero.task = { kind: 'deliver', buildingId: state.world.buildings[0]!.id };
    expect(bridge.sendMessage('What should I do?', 'what_now')).toBe(true);
    expect(sockets[0].sent[1].type).toBe('user_message');
    expect(sockets[0].sent[1].intent).toBe('what_now');
    expect(sockets[0].sent[1].context).toMatchObject({
      mission_id: '1', objective_id: 'gather-hub',
      player: { action: 'deliver', carrying: { kind: 'materials', amount: 2 }, night: state.world.isNightNow() },
    });

    // Server asks for a read tool
    sockets[0].receive({ type: 'tool_request', id: 'req-1', name: 'get_current_objective', args: {} });
    const toolReply = sockets[0].sent[2];
    expect(toolReply.type).toBe('tool_result');
    expect(toolReply.id).toBe('req-1');
    expect(toolReply.ok).toBe(true);
    expect((toolReply.result as Record<string, unknown>).mission_id).toBeDefined();

    // Streaming + assistant_reset + new text + done
    sockets[0].receive({ type: 'assistant_delta', text: 'Too long code...' });
    expect(bridge.getSnapshot().messages.at(-1)?.text).toBe('Too long code...');

    sockets[0].receive({ type: 'assistant_reset' });
    expect(bridge.getSnapshot().messages.at(-1)?.text).toBe('');

    sockets[0].receive({ type: 'assistant_delta', text: 'Try checking ' });
    sockets[0].receive({ type: 'assistant_delta', text: 'the hub!' });
    sockets[0].receive({ type: 'assistant_done' });

    const snap = bridge.getSnapshot();
    expect(snap.streaming).toBe(false);
    expect(snap.messages.at(-1)?.text).toBe('Try checking the hub!');

    bridge.disconnect();
  });

  it('reconnects with the exact same session_id after disconnect', () => {
    vi.useFakeTimers();
    const sockets: FakeSocket[] = [];
    const bridge = new AssistantBridge({
      url: 'ws://test/ws',
      sessionId: 'sess-keep',
      reconnectBaseMs: 500,
      getState: () => makeWorldState(),
      createSocket: () => {
        const s = new FakeSocket();
        sockets.push(s);
        return s;
      },
    });

    bridge.connect();
    sockets[0].open();
    sockets[0].close();
    expect(bridge.getSnapshot().status).toBe('offline');

    vi.advanceTimersByTime(600);
    expect(sockets).toHaveLength(2);
    sockets[1].open();
    expect(bridge.getSnapshot().status).toBe('connected');
    expect(sockets[1].sent[0]).toEqual({
      type: 'hello',
      session_id: 'sess-keep',
      locale: 'en',
      protocol_version: PROTOCOL_VERSION,
      player_id: getOrCreatePlayerId(),
    });
    expect(sockets[1].sent[0].player_id).toBe(sockets[0].sent[0].player_id);

    bridge.disconnect();
  });

  it('sends cancel while streaming and stops streaming cleanly', () => {
    const sockets: FakeSocket[] = [];
    const bridge = new AssistantBridge({
      url: 'ws://test/ws',
      getState: () => makeWorldState(),
      createSocket: () => {
        const s = new FakeSocket();
        sockets.push(s);
        return s;
      },
    });

    bridge.connect();
    sockets[0].open();
    bridge.sendMessage('Help');
    expect(bridge.getSnapshot().streaming).toBe(true);

    bridge.cancel();
    expect(bridge.getSnapshot().streaming).toBe(false);
    expect(sockets[0].sent.at(-1)).toEqual({ type: 'cancel' });

    bridge.disconnect();
  });

  it('sends learner profile in hello and updates it on sendHello()', () => {
    const sockets: FakeSocket[] = [];
    let currentProfile = { name: 'Laila', age_band: '10_13' as const, experience: 'blocks' as const };
    const bridge = new AssistantBridge({
      url: 'ws://test/ws',
      sessionId: 'sess-prof',
      getState: () => makeWorldState(),
      getProfile: () => currentProfile,
      createSocket: () => {
        const s = new FakeSocket();
        sockets.push(s);
        return s;
      },
    });

    bridge.connect();
    sockets[0].open();
    expect(sockets[0].sent[0]).toEqual({
      type: 'hello',
      session_id: 'sess-prof',
      locale: 'en',
      protocol_version: PROTOCOL_VERSION,
      player_id: getOrCreatePlayerId(),
      profile: { name: 'Laila', age_band: '10_13', experience: 'blocks' },
    });

    currentProfile = { name: 'ليلى', age_band: '10_13', experience: 'blocks' };
    bridge.sendHello();
    expect(sockets[0].sent[1]).toEqual({
      type: 'hello',
      session_id: 'sess-prof',
      locale: 'en',
      protocol_version: PROTOCOL_VERSION,
      player_id: getOrCreatePlayerId(),
      profile: { name: 'ليلى', age_band: '10_13', experience: 'blocks' },
    });

    bridge.disconnect();
  });

  it('sends a stable player_id and clears local chat when memory_cleared arrives', () => {
    const storage = memoryStorage();
    const sockets: FakeSocket[] = [];
    const bridge = new AssistantBridge({
      url: 'ws://test/ws',
      sessionId: 'sess-player',
      getPlayerId: () => getOrCreatePlayerId(storage),
      getState: () => makeWorldState(),
      createSocket: () => {
        const s = new FakeSocket();
        sockets.push(s);
        return s;
      },
    });

    expect(bridge.forgetMe()).toBe(false);
    bridge.connect();
    expect(bridge.getSnapshot().status).toBe('connecting');
    expect(bridge.forgetMe()).toBe(false);

    sockets[0].open();
    const playerId = getOrCreatePlayerId(storage);
    expect(sockets[0].sent[0]).toEqual({
      type: 'hello',
      session_id: 'sess-player',
      locale: 'en',
      protocol_version: PROTOCOL_VERSION,
      player_id: playerId,
    });
    expect(Object.keys(sockets[0].sent[0]).sort()).toEqual([
      'locale',
      'player_id',
      'protocol_version',
      'session_id',
      'type',
    ]);

    bridge.sendHello();
    expect(sockets[0].sent[1].player_id).toBe(playerId);

    expect(bridge.forgetMe()).toBe(true);
    expect(sockets[0].sent.at(-1)).toEqual({ type: 'forget_me' });

    expect(bridge.sendMessage('Remember this')).toBe(true);
    expect(bridge.getSnapshot().messages).toHaveLength(2);
    sockets[0].receive({ type: 'memory_cleared' });
    const snap = bridge.getSnapshot();
    expect(snap.messages).toEqual([]);
    expect(snap.streaming).toBe(false);
    expect(snap.memoryClearedAt).toEqual(expect.any(Number));

    bridge.disconnect();
    expect(bridge.forgetMe()).toBe(false);
  });
});

function memoryStorage(): PlayerIdStorage {
  const values = new Map<string, string>();
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      values.set(key, value);
    },
  };
}
