/**
 * Gemini Live sessions for HUB voice chat. The AI server mints a single-use token
 * locked to one model and setup (POST /api/live-token); the browser then talks to
 * Gemini Live directly, so API keys never reach the page.
 */
import { resolveAssistantWsUrl } from '../assistantBridge';

export type LivePurpose = 'listen' | 'speak';
export type VoiceTone = 'neutral' | 'celebrate' | 'playful' | 'concern' | 'encourage' | 'explain';

export interface LiveToken {
  token: string;
  model: string;
  url: string;
  attempt: number;
  more: boolean;
}

/** One message from Gemini Live (only the fields HUB uses). */
export interface LiveServerMessage {
  setupComplete?: object;
  serverContent?: {
    modelTurn?: { parts?: Array<{ inlineData?: { data: string; mimeType?: string } }> };
    inputTranscription?: { text?: string };
    interimInputTranscription?: { text?: string };
    outputTranscription?: { text?: string };
    turnComplete?: boolean;
    generationComplete?: boolean;
    interrupted?: boolean;
  };
}

export function liveTokenEndpoint(wsUrl = resolveAssistantWsUrl()): string {
  try {
    const url = new URL(wsUrl);
    url.protocol = url.protocol === 'wss:' ? 'https:' : 'http:';
    url.pathname = '/api/live-token';
    url.search = '';
    url.hash = '';
    return url.toString();
  } catch {
    return 'http://127.0.0.1:8787/api/live-token';
  }
}

export async function fetchLiveToken(purpose: LivePurpose, attempt = 0, tone: VoiceTone = 'neutral'): Promise<LiveToken | null> {
  try {
    const res = await fetch(liveTokenEndpoint(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ purpose, attempt, tone: tone === 'neutral' ? undefined : tone }),
    });
    if (!res.ok) return null;
    return (await res.json()) as LiveToken;
  } catch {
    return null;
  }
}

export interface LiveConnection {
  send(message: object): void;
  close(): void;
  readonly model: string;
}

export interface LiveHandlers {
  onMessage(message: LiveServerMessage): void;
  /** The session ended. `failed` is true when it closed with an error (often a spent quota). */
  onClose(failed: boolean, reason: string): void;
}

/** Open a Live session with a fresh token. Resolves once the server accepts the setup. */
export async function openLive(
  purpose: LivePurpose,
  handlers: LiveHandlers,
  attempt = 0,
  tone: VoiceTone = 'neutral',
): Promise<LiveConnection | null> {
  const tok = await fetchLiveToken(purpose, attempt, tone);
  if (!tok) return null;
  return new Promise((resolve) => {
    let ready = false;
    let closed = false;
    const ws = new WebSocket(`${tok.url}?access_token=${encodeURIComponent(tok.token)}`);
    const conn: LiveConnection = {
      model: tok.model,
      send: (message) => {
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(message));
      },
      close: () => {
        closed = true;
        if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) ws.close();
      },
    };
    ws.onopen = () => ws.send(JSON.stringify({ setup: { model: `models/${tok.model}` } }));
    ws.onmessage = async (event) => {
      const raw = typeof event.data === 'string' ? event.data : await (event.data as Blob).text();
      let msg: LiveServerMessage;
      try {
        msg = JSON.parse(raw) as LiveServerMessage;
      } catch {
        return;
      }
      if (!ready && msg.setupComplete) {
        ready = true;
        resolve(conn);
        return;
      }
      handlers.onMessage(msg);
    };
    ws.onclose = (event) => {
      const failed = !closed && event.code !== 1000;
      if (!ready) {
        // Out of quota on this model: try the next one the server offers.
        if (tok.more && failed) void openLive(purpose, handlers, attempt + 1, tone).then(resolve);
        else resolve(null);
        return;
      }
      handlers.onClose(failed, event.reason);
    };
  });
}

/** Base64 of little-endian 16-bit PCM. */
export function pcmToBase64(samples: Int16Array): string {
  const bytes = new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength);
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary);
}

export function base64ToPcm(data: string): Int16Array {
  const binary = atob(data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Int16Array(bytes.buffer, 0, Math.floor(bytes.length / 2));
}
