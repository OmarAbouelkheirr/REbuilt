/**
 * In-game AI Assistant HUD button + chat panel (GAME-1).
 * Connects to the local ai-server via AssistantBridge, supports streaming,
 * quick actions, RTL Arabic text with LTR code blocks, graceful offline disabled state,
 * and dev-only eval snapshot export.
 */
import { Fragment, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getAssistantBridge, type AssistantIntent, type ChatMessage } from '../assistant/assistantBridge';
import { getProactiveCoach, type ProactiveNudge } from '../assistant/proactiveCoach';
import { getObjectiveSnapshot } from '../assistant/proactiveHooks';
import { captureEvalSnapshot } from '../assistant/toolHandlers';
import { play } from '../audio/sfx';
import type { GameWorld } from '../sim/world';
import { useGame } from '../store';
import { Badge } from './Hud';

const ARABIC_RE = /[\u0600-\u06FF]/;

const THINKING_PHRASES_AR = [
  'همم بفكر…',
  'استنى هقولك أهو…',
  'ببص على الوضع…',
  'ثانية واحدة أظبطلك الإجابة…',
  'تمام، بجهّزلك الرد…',
] as const;

const THINKING_PHRASES_EN = [
  'Hmm, thinking…',
  'Hold on, checking…',
  'Looking into it…',
  'One sec, almost ready…',
  'Putting it together…',
] as const;

function hasArabic(text: string): boolean {
  return ARABIC_RE.test(text);
}

function ThinkingIndicator({ arabic }: { arabic: boolean }) {
  const phrases = arabic ? THINKING_PHRASES_AR : THINKING_PHRASES_EN;
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => {
      setIndex((i) => (i + 1) % phrases.length);
    }, 1600);
    return () => window.clearInterval(id);
  }, [phrases.length]);

  return (
    <span className="asst-typing" role="status" aria-live="polite">
      <span className="asst-typing-bars" aria-hidden="true">
        <span />
        <span />
        <span />
      </span>
      <span key={index} className="asst-typing-phrase">
        {phrases[index]}
      </span>
    </span>
  );
}

interface TextSegment {
  kind: 'text' | 'bold' | 'block' | 'inline';
  value: string;
}

/** Splits message text into prose, bold spans, fenced code blocks, and inline code so code always stays LTR. */
function parseMessageSegments(text: string): TextSegment[] {
  const out: TextSegment[] = [];
  const blockRe = /```(?:[a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g;
  let last = 0;
  let match: RegExpExecArray | null;

  const pushInline = (chunk: string) => {
    const inlineRe = /`([^`\n]+)`|\*\*([^*\n]+)\*\*/g;
    let iLast = 0;
    let m: RegExpExecArray | null;
    while ((m = inlineRe.exec(chunk)) !== null) {
      if (m.index > iLast) out.push({ kind: 'text', value: chunk.slice(iLast, m.index) });
      if (m[1] !== undefined) {
        out.push({ kind: 'inline', value: m[1] });
      } else if (m[2] !== undefined) {
        out.push({ kind: 'bold', value: m[2] });
      }
      iLast = m.index + m[0].length;
    }
    if (iLast < chunk.length) out.push({ kind: 'text', value: chunk.slice(iLast) });
  };

  while ((match = blockRe.exec(text)) !== null) {
    if (match.index > last) pushInline(text.slice(last, match.index));
    out.push({ kind: 'block', value: match[1].replace(/\n$/, '') });
    last = match.index + match[0].length;
  }
  if (last < text.length) pushInline(text.slice(last));
  return out;
}

function MessageBody({ message, replyArabic }: { message: ChatMessage; replyArabic: boolean }) {
  const isThinking = message.text.length === 0 && Boolean(message.streaming);
  const rtl = isThinking ? replyArabic : hasArabic(message.text);
  const segments = parseMessageSegments(message.text);
  return (
    <div
      className={`asst-bubble asst-${message.role} ${message.error ? 'is-error' : ''}`}
      dir={rtl ? 'rtl' : 'ltr'}
    >
      {segments.length === 0 && message.streaming ? (
        <ThinkingIndicator arabic={replyArabic} />
      ) : (
        segments.map((seg, idx) => {
          if (seg.kind === 'block') {
            return (
              <pre key={idx} className="asst-code-block" dir="ltr">
                <code>{seg.value}</code>
              </pre>
            );
          }
          if (seg.kind === 'inline') {
            return (
              <code key={idx} className="asst-code-inline" dir="ltr">
                {seg.value}
              </code>
            );
          }
          if (seg.kind === 'bold') {
            return <strong key={idx}>{seg.value}</strong>;
          }
          return <Fragment key={idx}>{seg.value}</Fragment>;
        })
      )}
    </div>
  );
}

function downloadEvalSnapshot(world: GameWorld): void {
  const st = useGame.getState();
  const snap = captureEvalSnapshot({
    world,
    director: st.director,
    terminalMachineId: st.terminalMachineId,
    terminalBuildingId: st.terminalBuildingId,
    ordersOpen: st.ordersOpen,
    codeTextMode: st.codeTextMode,
  });
  const missionId = st.director?.mission?.id ?? 'free';
  const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `eval-snapshot-${missionId}-${Date.now()}.json`;
  a.click();
  URL.revokeObjectURL(url);
}

/** Reusable chat body for both the floating AI drawer and the embedded IDE "Ask HUB" tab. */
export function AssistantChatBody({ world, embedded = false }: { world: GameWorld; embedded?: boolean }) {
  const bridge = getAssistantBridge();
  const snap = useSyncExternalStore(bridge.subscribe, bridge.getSnapshot, bridge.getSnapshot);
  const [input, setInput] = useState('');
  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const connected = snap.status === 'connected';

  useEffect(() => {
    bridge.connect();
  }, [bridge]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [snap.messages]);

  useEffect(() => {
    if (connected) inputRef.current?.focus();
  }, [connected]);

  const send = (text: string, intent?: AssistantIntent) => {
    if (!connected || snap.streaming) return;
    getProactiveCoach().markChatUsed();
    if (bridge.sendMessage(text, intent)) {
      play('click');
    }
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    send(input);
    setInput('');
  };

  const lastUserArabic = (() => {
    for (let i = snap.messages.length - 1; i >= 0; i--) {
      if (snap.messages[i].role === 'user') return hasArabic(snap.messages[i].text);
    }
    return hasArabic(input);
  })();

  const onQuickExplainMore = () => {
    const st = useGame.getState();
    st.director?.requestHint();
    st.bump();
    send(lastUserArabic ? 'ممكن توضحلي أكتر؟' : 'Can you explain more?', 'explain_more');
  };

  if (!connected) {
    return (
      <div className={`asst-embedded-offline ${embedded ? 'is-embedded' : ''}`}>
        <Badge speaker="hub" />
        <strong>HUB Assistant is offline</strong>
        <p className="muted">Start the local AI server to chat with HUB directly inside the IDE.</p>
      </div>
    );
  }

  return (
    <div className={embedded ? 'asst-embedded' : 'asst-body-wrap'}>
      {embedded && import.meta.env.DEV && (
        <div className="asst-embedded-bar">
          <small className="muted">Ask in English or العربية</small>
          <button
            type="button"
            className="kit kit-steel asst-head-btn"
            data-testid="assistant-snapshot"
            title="Export eval snapshot JSON (dev only)"
            onClick={() => downloadEvalSnapshot(world)}
          >
            Snap
          </button>
        </div>
      )}

      <div className="asst-quick" role="group" aria-label="Quick questions">
        <button
          type="button"
          className="kit kit-cream asst-quick-btn"
          data-testid="assistant-quick-what-now"
          disabled={snap.streaming}
          onClick={() => send(lastUserArabic ? 'المفروض أعمل إيه دلوقتي؟' : 'What should I do right now?', 'what_now')}
        >
          What now?
        </button>
        <button
          type="button"
          className="kit kit-cream asst-quick-btn"
          data-testid="assistant-quick-explain-more"
          disabled={snap.streaming}
          onClick={onQuickExplainMore}
        >
          Explain more
        </button>
        <button
          type="button"
          className="kit kit-cream asst-quick-btn"
          data-testid="assistant-quick-concept"
          disabled={snap.streaming}
          onClick={() =>
            send(
              lastUserArabic ? 'اشرحلي الفكرة البرمجية هنا.' : 'Explain the programming concept here.',
              'explain_concept',
            )
          }
        >
          Explain concept
        </button>
      </div>

      <div className="asst-messages" ref={listRef} data-testid="assistant-messages">
        {snap.messages.length === 0 && (
          <p className="asst-empty muted">
            Ask HUB what to do next, why a machine stopped, or how a coding concept works.
          </p>
        )}
        {snap.messages.map((m, idx) => {
          let replyArabic = false;
          if (m.role === 'assistant') {
            for (let i = idx - 1; i >= 0; i--) {
              if (snap.messages[i].role === 'user') {
                replyArabic = hasArabic(snap.messages[i].text);
                break;
              }
            }
          }
          return <MessageBody key={m.id} message={m} replyArabic={replyArabic} />;
        })}
      </div>

      {snap.lastError && (
        <div className="asst-error-bar" role="alert">
          {snap.lastError}
        </div>
      )}

      <form className="asst-form" onSubmit={onSubmit}>
        <input
          ref={inputRef}
          type="text"
          className="asst-input"
          data-testid="assistant-input"
          dir="auto"
          placeholder="Ask HUB… / اسأل HUB…"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={snap.streaming}
          maxLength={2000}
        />
        {snap.streaming ? (
          <button type="button" className="kit kit-rust asst-send-btn" onClick={() => bridge.cancel()}>
            Stop
          </button>
        ) : (
          <button
            type="submit"
            className="kit kit-amber asst-send-btn"
            data-testid="assistant-send"
            disabled={!input.trim()}
          >
            Send
          </button>
        )}
      </form>
    </div>
  );
}

function ProactiveNudgeBubble({
  nudge,
  arabic,
  inTerminal,
  onAccept,
  onDismiss,
}: {
  nudge: ProactiveNudge;
  arabic: boolean;
  inTerminal: boolean;
  onAccept: () => void;
  onDismiss: () => void;
}) {
  return (
    <aside
      className={`asst-nudge card ${inTerminal ? 'is-in-terminal' : ''}`}
      data-testid="assistant-proactive-nudge"
      dir={arabic ? 'rtl' : 'ltr'}
      role="status"
      aria-live="polite"
    >
      <div className="asst-nudge-top">
        <Badge speaker="hub" small />
        <p className="asst-nudge-text">{arabic ? nudge.messageAr : nudge.messageEn}</p>
        <button
          type="button"
          className="asst-nudge-close"
          data-testid="assistant-nudge-dismiss"
          aria-label={arabic ? 'إغلاق الاقتراح' : 'Dismiss suggestion'}
          onClick={onDismiss}
        >
          ✕
        </button>
      </div>
      <div className="asst-nudge-actions">
        <button
          type="button"
          className="kit kit-teal asst-nudge-accept"
          data-testid="assistant-nudge-accept"
          onClick={onAccept}
        >
          {arabic ? 'أيوه، ساعدني' : 'Yes, help me'}
        </button>
      </div>
    </aside>
  );
}

export function AssistantPanel({ world }: { world: GameWorld }) {
  const bridge = getAssistantBridge();
  const coach = getProactiveCoach();
  const snap = useSyncExternalStore(bridge.subscribe, bridge.getSnapshot, bridge.getSnapshot);
  const nudge = useSyncExternalStore(coach.subscribe, coach.getSnapshot, coach.getSnapshot);
  const open = useGame((s) => s.assistantOpen);
  const inTerminal = useGame((s) => Boolean(s.terminalMachineId || s.terminalBuildingId || s.ordersOpen));
  const profileName = useGame((s) => s.profile?.name ?? '');

  useEffect(() => {
    bridge.connect();
  }, [bridge]);

  // Clear active nudge whenever the player opens HUB chat.
  useEffect(() => {
    if (open) coach.markChatUsed();
  }, [open, coach]);

  // Gently poll for idle pauses inside active coding lessons (0 API calls).
  useEffect(() => {
    const check = () => {
      const { objectiveKey, inCodeLesson } = getObjectiveSnapshot(world);
      const st = useGame.getState();
      coach.checkIdle({
        objectiveKey,
        inCodeLesson,
        hasOpenEditor: Boolean(st.terminalMachineId || st.terminalBuildingId || st.ordersOpen),
        assistantOpen: st.assistantOpen,
      });
    };
    check();
    const id = window.setInterval(check, 5000);
    return () => window.clearInterval(id);
  }, [world, coach]);

  // Dev-only helper on window for scripting eval snapshots.
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    const win = window as unknown as {
      __rebootCaptureAssistantSnapshot?: () => ReturnType<typeof captureEvalSnapshot>;
    };
    win.__rebootCaptureAssistantSnapshot = () => {
      const st = useGame.getState();
      return captureEvalSnapshot({
        world: st.world ?? world,
        director: st.director,
        terminalMachineId: st.terminalMachineId,
        terminalBuildingId: st.terminalBuildingId,
        ordersOpen: st.ordersOpen,
        codeTextMode: st.codeTextMode,
      });
    };
    return () => {
      delete win.__rebootCaptureAssistantSnapshot;
    };
  }, [world]);

  // Close floating drawer automatically if the server disconnects.
  useEffect(() => {
    if (snap.status !== 'connected' && open && !inTerminal) {
      useGame.setState({ assistantOpen: false });
    }
  }, [snap.status, open, inTerminal]);

  const connected = snap.status === 'connected';
  const preferArabic = (() => {
    for (let i = snap.messages.length - 1; i >= 0; i--) {
      if (snap.messages[i].role === 'user') return hasArabic(snap.messages[i].text);
    }
    return hasArabic(profileName);
  })();

  const nudgeEl =
    nudge && connected && !open ? (
      <ProactiveNudgeBubble
        nudge={nudge}
        arabic={preferArabic}
        inTerminal={inTerminal}
        onAccept={() => {
          const accepted = coach.accept();
          if (!accepted) return;
          useGame.setState({ assistantOpen: true });
          bridge.sendMessage(preferArabic ? accepted.promptAr : accepted.promptEn);
          play('click');
        }}
        onDismiss={() => {
          coach.dismiss();
          play('click');
        }}
      />
    ) : null;

  // When an IDE terminal is open, HUB lives inside the IDE's "Ask HUB" tab instead of floating.
  if (inTerminal) return nudgeEl;

  return (
    <>
      {nudgeEl}
      <button
        type="button"
        className={`asst-fab kit ${connected ? (open ? 'kit-amber' : 'kit-teal') : 'kit-steel is-offline'}`}
        data-testid="assistant-toggle"
        disabled={!connected}
        aria-expanded={open}
        aria-label={connected ? 'Ask HUB (?)' : 'HUB Assistant offline'}
        title={connected ? 'Ask HUB (?)' : 'Assistant offline — start local ai-server to chat'}
        onClick={() => {
          useGame.setState((s) => ({ assistantOpen: !s.assistantOpen }));
          play('click');
        }}
      >
        <Badge speaker="hub" small />
        <span className="asst-fab-label">{connected ? 'Ask HUB' : 'HUB Offline'}</span>
        {connected && <kbd>?</kbd>}
      </button>

      {open && connected && (
        <section className="asst-panel card" data-testid="assistant-panel" aria-label="HUB Assistant">
          <header className="asst-head">
            <Badge speaker="hub" small />
            <div className="asst-head-title">
              <strong>HUB Assistant</strong>
              <small className="muted">Ask in English or العربية</small>
            </div>
            {import.meta.env.DEV && (
              <button
                type="button"
                className="kit kit-steel asst-head-btn"
                data-testid="assistant-snapshot"
                title="Export eval snapshot JSON (dev only)"
                onClick={() => downloadEvalSnapshot(world)}
              >
                Snap
              </button>
            )}
            <button
              type="button"
              className="kit kit-steel asst-head-btn"
              aria-label="Close assistant"
              onClick={() => {
                useGame.setState({ assistantOpen: false });
                play('click');
              }}
            >
              ✕
            </button>
          </header>

          <AssistantChatBody world={world} />
        </section>
      )}
    </>
  );
}
