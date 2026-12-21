/**
 * WebSocket client connecting the REBOOT browser game to the local AI assistant server (ai-server/).
 * Handles hello handshake (including stable player_id), session_id across reconnects, tool_request
 * execution, streaming deltas, assistant_reset, cancel, forget_me / memory_cleared, and offline mode.
 */
import { useGame } from '../store';
import type { HelpClass } from '../learningPath';
import { inferAssistantTopic, noteAssistantQuestion } from '../report/learningJournal';
import { getLocale, t } from '../i18n';
import { getOrCreatePlayerId, toProtocolProfile, type LearnerProfile } from './profile';
import { buildTurnContext, type AssistantGameState } from './summarize';
import { executeAssistantTool } from './toolHandlers';
import type { VoiceTone } from './live/liveSession';

export const PROTOCOL_VERSION = 1;
export const DEFAULT_ASSISTANT_WS_URL = 'ws://127.0.0.1:8787/ws';

export type AssistantConnectionStatus = 'offline' | 'connecting' | 'connected';
export type AssistantIntent = 'what_now' | 'explain_more' | 'explain_concept';

export function replyTone(text: string, intent?: AssistantIntent, hasErrors = false): VoiceTone {
  if (hasErrors || /مش فاهم|مش عارف|مش شغال|غلط|\b(stuck|confused|error)\b/i.test(text)) return 'encourage';
  if (intent === 'explain_concept' || intent === 'explain_more' || /اشرح|فهمني|يعني ايه|\b(explain|why)\b/i.test(text)) return 'explain';
  if (/نكتة|نكته|هزر|\bjoke\b/i.test(text)) return 'playful';
  return 'neutral';
}

export interface ChatMessage {
  tone?: VoiceTone;
  id: string;
  role: 'user' | 'assistant';
  text: string;
  streaming?: boolean;
  error?: boolean;
}

export interface AssistantBridgeSnapshot {
  status: AssistantConnectionStatus;
  sessionId: string;
  messages: readonly ChatMessage[];
  streaming: boolean;
  lastError: string | null;
  /** Set when the server confirms `forget_me` with `memory_cleared`. */
  memoryClearedAt: number | null;
}

export interface WebSocketLike {
  readonly readyState: number;
  onopen: ((ev: unknown) => void) | null;
  onclose: ((ev: unknown) => void) | null;
  onerror: ((ev: unknown) => void) | null;
  onmessage: ((ev: { data: unknown }) => void) | null;
  send(data: string): void;
  close(): void;
}

export type WebSocketFactory = (url: string) => WebSocketLike;

export interface AssistantBridgeOptions {
  url?: string;
  locale?: 'ar' | 'en';
  sessionId?: string;
  getState?: () => AssistantGameState | null;
  getProfile?: () => LearnerProfile | null;
  /** Stable learner id sent on hello. Defaults to the localStorage UUID. */
  getPlayerId?: () => string;
  createSocket?: WebSocketFactory;
  reconnectBaseMs?: number;
  reconnectMaxMs?: number;
}

const WS_OPEN = 1;

function makeId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function defaultGetState(): AssistantGameState | null {
  const s = useGame.getState();
  if (!s.world) return null;
  return {
    world: s.world,
    director: s.director,
    terminalMachineId: s.terminalMachineId,
    terminalBuildingId: s.terminalBuildingId,
    ordersOpen: s.ordersOpen,
    codeTextMode: s.codeTextMode,
  };
}

/**
 * Whether this build talks to an assistant server at all: always in development, and in a
 * published build only when one is configured (VITE_ASSISTANT_WS_URL or ?assistantWs=). Players of
 * a published build without a server never see a dead "HUB Offline" button or socket errors.
 */
export function assistantEnabled(): boolean {
  if (typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('assistantWs'))
    return true;
  const env = (import.meta as unknown as { env?: Record<string, string | boolean | undefined> }).env;
  return Boolean(env?.VITE_ASSISTANT_WS_URL) || env?.DEV === true;
}

export function resolveAssistantWsUrl(): string {
  if (typeof window !== 'undefined') {
    const param = new URLSearchParams(window.location.search).get('assistantWs');
    if (param) return param;
  }
  const envUrl = (import.meta as unknown as { env?: Record<string, string | undefined> }).env
    ?.VITE_ASSISTANT_WS_URL;
  return envUrl || DEFAULT_ASSISTANT_WS_URL;
}

export class AssistantBridge {
  readonly sessionId: string;
  private readonly url: string;
  private locale: 'ar' | 'en';
  private readonly getState: () => AssistantGameState | null;
  private readonly getProfile: () => LearnerProfile | null;
  private readonly getPlayerId: () => string;
  private readonly createSocket: WebSocketFactory;
  private readonly reconnectBaseMs: number;
  private readonly reconnectMaxMs: number;

  private ws: WebSocketLike | null = null;
  private status: AssistantConnectionStatus = 'offline';
  private messages: ChatMessage[] = [];
  private streaming = false;
  private lastError: string | null = null;
  private memoryClearedAt: number | null = null;
  private disposed = false;
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private listeners = new Set<() => void>();
  private snapshotCache: AssistantBridgeSnapshot | null = null;

  constructor(opts: AssistantBridgeOptions = {}) {
    this.sessionId = opts.sessionId ?? makeId();
    this.url = opts.url ?? resolveAssistantWsUrl();
    this.locale = opts.locale ?? (getLocale() === 'ar-EG' ? 'ar' : 'en');
    this.getState = opts.getState ?? defaultGetState;
    this.getProfile = opts.getProfile ?? (() => useGame.getState().profile);
    this.getPlayerId = opts.getPlayerId ?? (() => getOrCreatePlayerId());
    this.createSocket = opts.createSocket ?? ((url) => new WebSocket(url) as unknown as WebSocketLike);
    this.reconnectBaseMs = opts.reconnectBaseMs ?? 1500;
    this.reconnectMaxMs = opts.reconnectMaxMs ?? 15000;
  }

  subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = (): AssistantBridgeSnapshot => {
    if (!this.snapshotCache) {
      this.snapshotCache = {
        status: this.status,
        sessionId: this.sessionId,
        messages: this.messages,
        streaming: this.streaming,
        lastError: this.lastError,
        memoryClearedAt: this.memoryClearedAt,
      };
    }
    return this.snapshotCache;
  };

  private notify(): void {
    this.snapshotCache = null;
    for (const l of this.listeners) l();
  }

  connect(): void {
    if (this.disposed) return;
    if (this.ws && (this.status === 'connecting' || this.status === 'connected')) return;
    this.clearReconnectTimer();
    this.status = 'connecting';
    this.notify();

    let sock: WebSocketLike;
    try {
      sock = this.createSocket(this.url);
    } catch {
      this.status = 'offline';
      this.notify();
      this.scheduleReconnect();
      return;
    }

    this.ws = sock;

    sock.onopen = () => {
      if (this.ws !== sock || this.disposed) return;
      this.reconnectAttempts = 0;
      this.status = 'connected';
      this.lastError = null;
      this.sendHello();
      this.notify();
    };

    sock.onmessage = (ev) => {
      if (this.ws !== sock || this.disposed) return;
      this.handleRawMessage(ev.data);
    };

    sock.onerror = () => {
      // Quietly handled on close; never throw unhandled errors into the game loop.
    };

    sock.onclose = () => {
      if (this.ws !== sock) return;
      this.ws = null;
      this.status = 'offline';
      if (this.streaming) {
        this.finishStreaming(true);
      }
      this.notify();
      if (!this.disposed) {
        this.scheduleReconnect();
      }
    };
  }

  disconnect(): void {
    this.disposed = true;
    this.clearReconnectTimer();
    if (this.ws) {
      const sock = this.ws;
      this.ws = null;
      try {
        sock.close();
      } catch {
        // ignore close errors
      }
    }
    this.status = 'offline';
    this.streaming = false;
    this.notify();
  }

  /** Triggers an immediate reconnect attempt when currently offline. */
  retryNow(): void {
    if (this.disposed || this.status !== 'offline') return;
    this.reconnectAttempts = 0;
    this.connect();
  }

  /** Updates the session locale and notifies the server immediately if connected. */
  setLocale(locale: 'ar' | 'en'): void {
    if (this.locale === locale) return;
    this.locale = locale;
    if (this.status === 'connected') {
      this.sendHello();
    }
  }

  /** Sends (or re-sends) the hello handshake with the latest learner profile and stable player_id. */
  sendHello(): void {
    const profile = toProtocolProfile(this.getProfile());
    const payload: Record<string, unknown> = {
      type: 'hello',
      session_id: this.sessionId,
      locale: this.locale,
      protocol_version: PROTOCOL_VERSION,
    };
    if (profile) payload.profile = profile;
    const playerId = this.getPlayerId().trim();
    if (playerId.length > 0 && playerId.length <= 128) payload.player_id = playerId;
    this.sendRaw(payload);
  }

  /**
   * Asks the server to delete this player's stored learner summary.
   * Returns false when the socket is not open. Confirmation arrives as `memory_cleared`.
   */
  forgetMe(): boolean {
    if (this.status !== 'connected' || !this.ws || this.ws.readyState !== WS_OPEN) return false;
    this.sendRaw({ type: 'forget_me' });
    return true;
  }

  sendMessage(text: string, intent?: AssistantIntent): boolean {
    const trimmed = text.trim();
    if (!trimmed || this.status !== 'connected' || !this.ws || this.ws.readyState !== WS_OPEN) {
      return false;
    }

    const state = this.getState();
    const context = state ? buildTurnContext(state) : undefined;

    this.lastError = null;
    const userMsg: ChatMessage = { id: makeId(), role: 'user', text: trimmed };
    const replyMsg: ChatMessage = { id: makeId(), role: 'assistant', text: '', streaming: true };
    replyMsg.tone = replyTone(trimmed, intent, context?.diagnostics.some(d => d.severity === 'error'));
    this.messages = [...this.messages, userMsg, replyMsg];
    this.streaming = true;
    this.notify();

    const payload: Record<string, unknown> = {
      type: 'user_message',
      text: trimmed,
    };
    if (intent) payload.intent = intent;
    if (context) payload.context = context;
    // Rule 5: clarifying / concept questions never penalize independence; explain_more is naming-level (c).
    const helpClass: HelpClass =
      intent === 'explain_concept'
        ? 'concept'
        : intent === 'explain_more'
          ? 'name'
          : 'clarify';
    state?.director?.notePilotHelp?.(helpClass);
    noteAssistantQuestion(
      inferAssistantTopic({
        intent,
        objective: context?.objective,
        diagnosticMessages: context?.diagnostics.map((d) => d.message),
      }),
    );
    this.sendRaw(payload);
    return true;
  }

  cancel(): void {
    if (!this.streaming) return;
    if (this.ws && this.ws.readyState === WS_OPEN) {
      this.sendRaw({ type: 'cancel' });
    }
    this.finishStreaming(false);
    this.notify();
  }

  clearMessages(): void {
    this.messages = [];
    this.lastError = null;
    this.notify();
  }

  private sendRaw(payload: Record<string, unknown>): void {
    if (!this.ws || this.ws.readyState !== WS_OPEN) return;
    try {
      this.ws.send(JSON.stringify(payload));
    } catch {
      // socket closing; onclose will handle transition
    }
  }

  private handleRawMessage(raw: unknown): void {
    if (typeof raw !== 'string') return;
    let msg: Record<string, unknown>;
    try {
      msg = JSON.parse(raw) as Record<string, unknown>;
    } catch {
      return;
    }

    switch (msg.type) {
      case 'assistant_delta': {
        const chunk = typeof msg.text === 'string' ? msg.text : '';
        if (!chunk) return;
        this.appendDelta(chunk);
        this.notify();
        break;
      }
      case 'assistant_reset': {
        this.resetCurrentReply();
        this.notify();
        break;
      }
      case 'assistant_done': {
        // The server reports how much help the reply gave (1 clarify, 2 concept, 3 name, 4 placement).
        // Only 3-4 lower independence; the bridge records nothing stronger than the server says.
        const rung = msg.help_rung;
        if (rung === 3 || rung === 4)
          this.getState()?.director?.notePilotHelp?.(rung === 3 ? 'name' : 'solution');
        this.finishStreaming(false);
        this.notify();
        break;
      }
      case 'tool_request': {
        this.handleToolRequest(msg);
        break;
      }
      case 'error': {
        const text =
          typeof msg.message === 'string'
            ? msg.message
            : t('assistant.genericError', undefined, 'Assistant error.');
        this.lastError = text;
        this.finishStreaming(true, text);
        this.notify();
        break;
      }
      case 'memory_cleared': {
        this.messages = [];
        this.streaming = false;
        this.lastError = null;
        this.memoryClearedAt = Date.now();
        this.notify();
        break;
      }
      default:
        break;
    }
  }

  private handleToolRequest(msg: Record<string, unknown>): void {
    const id = typeof msg.id === 'string' ? msg.id : '';
    const name = typeof msg.name === 'string' ? msg.name : '';
    const args =
      msg.args && typeof msg.args === 'object' && !Array.isArray(msg.args)
        ? (msg.args as Record<string, unknown>)
        : {};
    if (!id || !name) return;

    const state = this.getState();
    if (!state) {
      this.sendRaw({ type: 'tool_result', id, ok: false, error: 'game_not_ready' });
      return;
    }

    const res = executeAssistantTool(state, name, args);
    if (res.ok) {
      this.sendRaw({ type: 'tool_result', id, ok: true, result: res.result });
    } else {
      this.sendRaw({ type: 'tool_result', id, ok: false, error: res.error ?? 'error' });
    }
  }

  private appendDelta(chunk: string): void {
    const last = this.messages[this.messages.length - 1];
    if (last && last.role === 'assistant' && last.streaming) {
      this.messages = [...this.messages.slice(0, -1), { ...last, text: last.text + chunk }];
    } else {
      this.messages = [...this.messages, { id: makeId(), role: 'assistant', text: chunk, streaming: true }];
      this.streaming = true;
    }
  }

  private resetCurrentReply(): void {
    const last = this.messages[this.messages.length - 1];
    if (last && last.role === 'assistant' && last.streaming) {
      this.messages = [...this.messages.slice(0, -1), { ...last, text: '' }];
    }
  }

  private finishStreaming(errored: boolean, errorText?: string): void {
    this.streaming = false;
    const last = this.messages[this.messages.length - 1];
    if (!last || last.role !== 'assistant' || !last.streaming) return;
    if (errored && !last.text) {
      this.messages = [
        ...this.messages.slice(0, -1),
        { ...last, text: errorText ?? 'Connection lost.', streaming: false, error: true },
      ];
    } else {
      this.messages = [...this.messages.slice(0, -1), { ...last, streaming: false }];
    }
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private scheduleReconnect(): void {
    this.clearReconnectTimer();
    // Offline play is normal: after a few failures, retry every 2 minutes so the console stays quiet (F40).
    const delay =
      this.reconnectAttempts >= 3
        ? Math.max(this.reconnectMaxMs, 120_000)
        : Math.min(this.reconnectMaxMs, this.reconnectBaseMs * Math.pow(2, this.reconnectAttempts));
    this.reconnectAttempts += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }
}

let sharedBridge: AssistantBridge | null = null;

/** Singleton bridge used by the game HUD. */
export function getAssistantBridge(): AssistantBridge {
  if (!sharedBridge) {
    sharedBridge = new AssistantBridge();
  }
  return sharedBridge;
}
