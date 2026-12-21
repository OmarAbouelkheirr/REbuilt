/**
 * In-game AI Assistant HUD button + chat panel (GAME-1).
 * Connects to the local ai-server via AssistantBridge, supports streaming,
 * quick actions, RTL Arabic text with LTR code blocks, graceful offline disabled state,
 * and dev-only eval snapshot export.
 */
import { Fragment, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { getAssistantBridge, type AssistantIntent, type ChatMessage } from '../../assistant/assistantBridge';
import { getChatVoice } from '../../assistant/live/chatVoice';
import { getHandsFreeVoice } from '../../assistant/live/handsFreeVoice';
import { LiveListener, type ListenFailure } from '../../assistant/live/liveListener';
import { getProactiveCoach, type ProactiveNudge } from '../../assistant/proactiveCoach';
import { getObjectiveSnapshot } from '../../assistant/proactiveHooks';
import { captureEvalSnapshot } from '../../assistant/toolHandlers';
import { voiceIdForNudge } from '../../audio/hubVoice';
import { play } from '../../audio/sfx';
import { useHubSpeech } from '../../audio/useHubSpeech';
import { displayCode, displayInlineCode, t, useCodeLanguage, useLocale } from '../../i18n';
import type { GameWorld } from '../../sim/world';
import { useGame } from '../../store';
import { HubFace, HubVoiceButton } from '../hud/HubVoiceButton';
import { showObjectiveOnMap } from '../actions';
import { Badge } from '../hud/Hud';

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
  const codeLang = useCodeLanguage();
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
              <pre key={idx} className="asst-code-block" dir={codeLang === 'ar' ? 'rtl' : 'ltr'}>
                <code>{displayCode(seg.value, codeLang)}</code>
              </pre>
            );
          }
          if (seg.kind === 'inline') {
            return (
              <code key={idx} className="asst-code-inline" dir={codeLang === 'ar' ? 'rtl' : 'ltr'}>
                {displayInlineCode(seg.value, codeLang)}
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
const MIC_ERRORS: Record<ListenFailure, string> = {
  'no-speech': 'No speech detected. Check the mic above and try again. / مسمعتش كلام واضح، جرّب مايك تاني.',
  denied: 'HUB can\'t hear you: the microphone is blocked. Allow it in the browser, or type instead.',
  'no-mic': 'No microphone found. You can still type to HUB.',
  offline: 'HUB\'s ears are busy right now. Try again in a minute, or type instead.',
};

export function AssistantChatBody({ world, embedded = false }: { world: GameWorld; embedded?: boolean }) {
  const uiLocale = useLocale();
  const bridge = getAssistantBridge();
  const snap = useSyncExternalStore(bridge.subscribe, bridge.getSnapshot, bridge.getSnapshot);
  const [input, setInput] = useState('');
  const listRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const connected = snap.status === 'connected';
  const micEnabled = useGame((s) => s.settings.hubMic);
  const handsFree = getHandsFreeVoice();
  const handsFreeSnap = useSyncExternalStore(handsFree.subscribe, handsFree.getSnapshot, handsFree.getSnapshot);
  const [mic, setMic] = useState<'idle' | 'starting' | 'listening' | 'finishing'>('idle');
  const [micError, setMicError] = useState<ListenFailure | null>(null);
  const listenerRef = useRef<LiveListener | null>(null);
  const [hubTalking, setHubTalking] = useState(false);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState(() => handsFree.getSnapshot().deviceId);
  const [level, setLevel] = useState(0);
  const listening = mic === 'listening';
  const audible = level > 0.22;

  useEffect(() => {
    const media = navigator.mediaDevices;
    if (!micEnabled || !media?.enumerateDevices) return;
    let active = true;
    const refresh = async () => {
      const all = await media.enumerateDevices().catch(() => []);
      if (!active) return;
      const inputs = all.filter(d => d.kind === 'audioinput' && d.deviceId && d.deviceId !== 'communications');
      setDevices(inputs);
      setDeviceId(id => inputs.some(d => d.deviceId === id) ? id : '');
    };
    void refresh();
    media.addEventListener('devicechange', refresh);
    return () => {
      active = false;
      media.removeEventListener('devicechange', refresh);
    };
  }, [micEnabled, listening]);

  useEffect(() => {
    bridge.connect();
  }, [bridge]);

  useEffect(() => {
    const voice = getChatVoice();
    voice.install();
    const off = voice.speaker.onChange(setHubTalking);
    return () => {
      off();
      // Keep spoken replies alive when closing chat during hands-free voice mode.
      if (!getHandsFreeVoice().isActive()) {
        voice.stop();
      }
      listenerRef.current?.cancel();
    };
  }, []);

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

  const finishTalking = async () => {
    const listener = listenerRef.current;
    if (!listener) return;
    setMic('finishing');
    const said = await listener.stop();
    if (listenerRef.current !== listener) return;
    listenerRef.current = null;
    setMic('idle');
    setInput('');
    if (!said) {
      setMicError('no-speech');
      return;
    }
    getChatVoice().markNextReplyVoiced();
    send(said);
  };

  const onMic = async () => {
    if (handsFree.isActive()) return;
    if (mic === 'listening') {
      void finishTalking();
      return;
    }
    if (mic !== 'idle' || snap.streaming) return;
    getChatVoice().stop();
    setMicError(null);
    setMic('starting');
    setLevel(0);
    const listener = new LiveListener();
    listenerRef.current = listener;
    const failure = await listener.start(
      (text) => setInput(text),
      () => void finishTalking(),
      deviceId,
      setLevel,
    );
    if (listenerRef.current !== listener) return;
    if (failure) {
      listenerRef.current = null;
      setMicError(failure);
      setMic('idle');
      return;
    }
    play('click');
    setMic('listening');
  };

  const lastUserArabic = (() => {
    for (let i = snap.messages.length - 1; i >= 0; i--) {
      if (snap.messages[i].role === 'user') return hasArabic(snap.messages[i].text);
    }
    return uiLocale === 'ar-EG' || hasArabic(input);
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
        <strong>{t('assistant.offlineTitle', undefined, 'HUB Assistant is offline')}</strong>
        <p className="muted">
          {t('assistant.offlineDesc', undefined, 'HUB is offline. Start the local AI server to chat with HUB here.')}
        </p>
      </div>
    );
  }

  return (
    <div className={embedded ? 'asst-embedded' : 'asst-body-wrap'}>
      {embedded && import.meta.env.DEV && (
        <div className="asst-embedded-bar">
          <small className="muted">{t('assistant.langHint', undefined, 'Ask in English')}</small>
          <button
            type="button"
            className="kit kit-steel asst-head-btn"
            data-testid="assistant-snapshot"
            title={t('assistant.snapTitle', undefined, 'Export eval snapshot JSON (dev only)')}
            onClick={() => downloadEvalSnapshot(world)}
          >
            {t('assistant.snap', undefined, 'Snap')}
          </button>
        </div>
      )}

      <div className="asst-quick" role="group" aria-label={t('assistant.quickAria', undefined, 'Quick questions')}>
        <button
          type="button"
          className="kit kit-cream asst-quick-btn"
          data-testid="assistant-quick-what-now"
          disabled={snap.streaming}
          onClick={() => send(lastUserArabic ? 'المفروض أعمل إيه دلوقتي؟' : 'What should I do right now?', 'what_now')}
        >
          {t('assistant.whatNow', undefined, 'What now?')}
        </button>
        <button
          type="button"
          className="kit kit-cream asst-quick-btn"
          data-testid="assistant-quick-explain-more"
          disabled={snap.streaming}
          onClick={onQuickExplainMore}
        >
          {t('assistant.explainMore', undefined, 'Explain more')}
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
          {t('assistant.explainConcept', undefined, 'Explain concept')}
        </button>
      </div>

      <div className="asst-messages" ref={listRef} data-testid="assistant-messages">
        {snap.messages.length === 0 && (
          <p className="asst-empty muted">
            {t(
              'assistant.empty',
              undefined,
              'Ask HUB what to do next, why a machine stopped, or how a coding concept works.',
            )}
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
      {listening && (
        <div className={`asst-recording${audible ? ' has-sound' : ''}`} role="status">
          <span className="asst-mic-disc" aria-hidden="true">
            <span className="asst-mic-ring" style={{ transform: `scale(${audible ? 1 + level * 0.8 : 1})` }} />
            <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <rect x="9" y="2" width="6" height="12" rx="3" fill="currentColor" />
              <path d="M5 10a7 7 0 0 0 14 0M12 17v5M9 22h6" />
            </svg>
          </span>
          <span>{audible ? 'Sound detected' : 'Mic on · Quiet'}</span>
          <span lang="ar" dir="rtl">{audible ? 'فيه صوت' : 'مفيش صوت واضح'}</span>
        </div>
      )}
      {!listening && micEnabled && devices.length > 0 && (
        <label style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', fontSize: '0.8rem' }}>
          {t('assistant.micLabel', undefined, 'Mic')}
          <select style={{ minWidth: 0, flex: 1 }} value={deviceId} disabled={mic !== 'idle'}
            onChange={e => { setDeviceId(e.target.value); handsFree.setDeviceId(e.target.value); setMicError(null); }}>
            <option value="">
              {devices.find(d => d.deviceId === 'default')?.label || t('assistant.micDefault', undefined, 'System default')}
            </option>
            {devices.filter(d => d.deviceId !== 'default').map((d, i) => (
              <option key={d.deviceId} value={d.deviceId}>
                {d.label || t('assistant.micIndexed', { n: i + 1 }, 'Mic {n}')}
              </option>
            ))}
          </select>
        </label>
      )}
      {micError && (
        <div className="asst-error-bar" role="alert" data-testid="assistant-mic-error">
          {t(`assistant.micError.${micError}`, undefined, MIC_ERRORS[micError])}
        </div>
      )}

      <form className="asst-form" onSubmit={onSubmit}>
        <input
          ref={inputRef}
          type="text"
          className="asst-input"
          data-testid="assistant-input"
          dir="auto"
          placeholder={
            listening
              ? t('assistant.speakNow', undefined, 'Speak now…')
              : t('assistant.placeholder', undefined, 'Ask HUB…')
          }
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={snap.streaming || mic !== 'idle'}
          maxLength={2000}
        />
        {hubTalking && (
          <button
            type="button"
            className="kit kit-steel asst-send-btn"
            data-testid="assistant-hush"
            title={t('assistant.hushTitle', undefined, 'Stop HUB talking')}
            onClick={() => getChatVoice().stop()}
          >
            {t('assistant.hush', undefined, 'Hush')}
          </button>
        )}
        {micEnabled && (
          <button
            type="button"
            className={`kit ${listening ? 'kit-rust' : 'kit-steel'} asst-send-btn asst-mic-btn`}
            data-testid="assistant-mic"
            aria-pressed={mic === 'listening'}
            title={
              handsFreeSnap.active
                ? t('assistant.handsFreeActiveTitle', undefined, 'Hands-free voice mode is active')
                : mic === 'listening'
                  ? t('assistant.doneTalkingTitle', undefined, 'Done talking')
                  : t('assistant.talkTitle', undefined, 'Talk to HUB')
            }
            disabled={handsFreeSnap.active || snap.streaming || mic === 'starting' || mic === 'finishing'}
            onClick={() => void onMic()}
          >
            {mic === 'listening'
              ? t('common.done', undefined, 'Done')
              : mic === 'idle'
                ? t('assistant.talk', undefined, 'Talk')
                : '…'}
          </button>
        )}
        {snap.streaming ? (
          <button
            type="button"
            className="kit kit-rust asst-send-btn"
            onClick={() => {
              getChatVoice().cancelPending();
              bridge.cancel();
            }}
          >
            {t('assistant.stop', undefined, 'Stop')}
          </button>
        ) : (
          <button
            type="submit"
            className="kit kit-amber asst-send-btn"
            data-testid="assistant-send"
            disabled={!input.trim() || mic !== 'idle'}
          >
            {t('assistant.send', undefined, 'Send')}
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
  const voiceId = voiceIdForNudge(nudge.reason);
  const handsFree = getHandsFreeVoice();
  const handsFreeActive = useSyncExternalStore(
    handsFree.subscribe,
    () => handsFree.getSnapshot().active,
    () => handsFree.getSnapshot().active,
  );
  const spokenLang: 'ar' | 'en' = arabic ? 'ar' : 'en';
  useEffect(() => {
    const { settings } = useGame.getState();
    if (!handsFreeActive && voiceId && settings.hubVoice && settings.volume > 0) {
      getChatVoice().stop();
    }
  }, [nudge.id, voiceId, handsFreeActive]);
  useHubSpeech(handsFreeActive ? [] : [voiceId], handsFreeActive ? null : nudge.id, spokenLang);
  const message = spokenLang === 'ar' ? nudge.messageAr : nudge.messageEn;
  useEffect(() => {
    if (voiceId || !nudge.mood || handsFreeActive) return;
    const { settings } = useGame.getState();
    const speaker = getChatVoice().speaker;
    if (!settings.hubVoice || !settings.volume || speaker.speaking) return;
    return speaker.speakCue(message, settings.volume, nudge.mood);
  }, [voiceId, nudge, message, handsFreeActive]);
  useEffect(() => {
    if (nudge.reason !== 'achievement' && nudge.reason !== 'off_course') return;
    const timer = window.setTimeout(() => {
      const coach = getProactiveCoach();
      if (coach.getSnapshot() === nudge) coach.markChatUsed();
    }, nudge.reason === 'achievement' ? 8500 : 15000);
    return () => window.clearTimeout(timer);
  }, [nudge]);
  return (
    <aside
      className={`asst-nudge card ${inTerminal ? 'is-in-terminal' : ''}`}
      data-testid="assistant-proactive-nudge"
      dir={arabic ? 'rtl' : 'ltr'}
      role="status"
      aria-live="polite"
    >
      <div className="asst-nudge-top" dir="ltr">
        {inTerminal ? (
          <span className="hv-mini" data-mood={nudge.mood ?? 'encourage'}>
            <HubFace speaking={Boolean(nudge.mood)} level={0} />
          </span>
        ) : <Badge speaker="hub" small />}
        <p className="asst-nudge-text" dir={arabic ? 'rtl' : 'ltr'}>{arabic ? nudge.messageAr : nudge.messageEn}</p>
        <button
          type="button"
          className="asst-nudge-close"
          data-testid="assistant-nudge-dismiss"
          aria-label={t('assistant.nudge.dismissAria', undefined, 'Dismiss suggestion')}
          onClick={onDismiss}
        >
          ✕
        </button>
      </div>
      {nudge.reason !== 'achievement' && <div className="asst-nudge-actions">
        <button
          type="button"
          className="kit kit-teal asst-nudge-accept"
          data-testid="assistant-nudge-accept"
          onClick={onAccept}
        >
          {nudge.reason === 'off_course'
            ? t('assistant.nudge.showOnMap', undefined, 'Show on map')
            : t('assistant.nudge.yesHelp', undefined, 'Yes, help me')}
        </button>
      </div>}
    </aside>
  );
}

export function AssistantPanel({ world }: { world: GameWorld }) {
  const uiLocale = useLocale();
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

  // Ensure ChatVoice listens for replies even before the chat drawer ever opens,
  // and cleanly release hands-free voice resources when leaving the game screen.
  useEffect(() => {
    getChatVoice().install();
    return () => {
      getHandsFreeVoice().stop();
      getChatVoice().stop();
    };
  }, []);

  // Clear active nudge whenever the player opens HUB chat.
  useEffect(() => {
    if (open) coach.markChatUsed();
  }, [open, coach]);

  // Observe actual campaign completions and stable destinations, never score a run here.
  useEffect(() => {
    const initial = useGame.getState().director;
    if (initial) coach.startSession(initial.s.learningPath);
    const check = () => {
      const { objectiveKey, inCodeLesson, currentObj } = getObjectiveSnapshot(world);
      const st = useGame.getState();
      if (!st.director) return;
      const editor = Boolean(st.terminalMachineId || st.terminalBuildingId || st.ordersOpen);
      const blocked = document.hidden || st.assistantOpen || st.onboardingOpen || st.briefOpen ||
        !!st.panel || !!st.cinematic || !!st.chapterComplete || world.dialogue.length > 0 ||
        getHandsFreeVoice().isActive() || bridge.getSnapshot().status !== 'connected' ||
        bridge.getSnapshot().streaming || getChatVoice().speaker.speaking;
      const target = currentObj?.target;
      const pos = target && (target.kind === 'building' || target.kind === 'node' ||
        (target.kind === 'machine' && objectiveKey === 'repair')) ? world.entityPosition(target) : null;
      const player = world.rover.mounted ? world.rover : world.hero;
      const destination = !editor && !world.paused && !inCodeLesson && !currentObj?.waitFor && target && pos
        ? { key: target.kind + '/' + target.id, distance: Math.hypot(pos.x - player.x, pos.z - player.z) }
        : null;
      coach.observeWorld(st.director.s.learningPath, objectiveKey, blocked, destination);
      if (blocked) return;
      coach.checkIdle({
        objectiveKey,
        inCodeLesson,
        hasOpenEditor: editor,
        assistantOpen: st.assistantOpen,
      });
    };
    const noteEdit = (event: Event) => {
      if (event.target instanceof Element && event.target.closest('.terminal')) coach.noteEditorActivity();
    };
    document.addEventListener('input', noteEdit);
    document.addEventListener('pointerdown', noteEdit);
    check();
    const id = window.setInterval(check, 1500);
    return () => {
      window.clearInterval(id);
      document.removeEventListener('input', noteEdit);
      document.removeEventListener('pointerdown', noteEdit);
    };
  }, [world, coach, bridge]);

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
    return uiLocale === 'ar-EG' || hasArabic(profileName);
  })();

  const nudgeEl =
    nudge && connected && !open ? (
      <ProactiveNudgeBubble
        key={nudge.id}
        nudge={nudge}
        arabic={preferArabic}
        inTerminal={inTerminal}
        onAccept={() => {
          const accepted = coach.accept();
          if (!accepted) return;
          if (accepted.reason === 'off_course') {
            const { currentObj } = getObjectiveSnapshot(world);
            const ref = currentObj?.target;
            if (ref && currentObj.id === accepted.objectiveKey && ref.kind + '/' + ref.id === accepted.targetKey) {
              showObjectiveOnMap(world, ref, currentObj.howTo ?? '');
            }
            return;
          }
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
  // Keep a Fragment root so opening/closing an editor does not remount the nudge and replay its voice.
  return (
    <>
      {nudgeEl}
      <HubVoiceButton connected={connected} inTerminal={inTerminal}
        mood={nudgeEl ? nudge?.mood ?? 'encourage' : undefined} />
      {!inTerminal && (
        <>
          {open && connected && (
            <section
              className="asst-panel card"
              data-testid="assistant-panel"
              aria-label={t('assistant.title', undefined, 'HUB Assistant')}
            >
              <header className="asst-head">
                <Badge speaker="hub" small />
                <div className="asst-head-title">
                  <strong>{t('assistant.title', undefined, 'HUB Assistant')}</strong>
                  <small className="muted">{t('assistant.langHint', undefined, 'Ask in English')}</small>
                </div>
                {import.meta.env.DEV && (
                  <button
                    type="button"
                    className="kit kit-steel asst-head-btn"
                    data-testid="assistant-snapshot"
                    title={t('assistant.snapTitle', undefined, 'Export eval snapshot JSON (dev only)')}
                    onClick={() => downloadEvalSnapshot(world)}
                  >
                    {t('assistant.snap', undefined, 'Snap')}
                  </button>
                )}
                <button
                  type="button"
                  className="kit kit-steel asst-head-btn"
                  aria-label={t('assistant.closeAria', undefined, 'Close assistant')}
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
      )}
    </>
  );
}
