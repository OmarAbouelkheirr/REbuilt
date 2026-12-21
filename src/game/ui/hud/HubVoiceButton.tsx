/**
 * Compact hands-free HUB voice button positioned next to "Ask HUB" (and kept
 * visible as a non-blocking active pill inside an IDE terminal when active).
 *
 * Explicit opt-in per session. One click starts listening; one click on Stop
 * immediately releases the microphone, audio graph, sockets, and playback.
 */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { VoiceTone } from '../../assistant/live/liveSession';
import { getChatVoice } from '../../assistant/live/chatVoice';
import '../styles/hubCompanion.css';
import { getHandsFreeVoice, type HandsFreePhase, type HandsFreeReason } from '../../assistant/live/handsFreeVoice';
import { play } from '../../audio/sfx';
import { t, useLocale } from '../../i18n';
import { useGame } from '../../store';

const ERROR_FALLBACK: Record<Exclude<HandsFreeReason, null>, string> = {
  denied: 'Mic blocked — allow microphone access',
  'no-mic': 'No microphone found',
  offline: 'HUB voice is busy right now',
  'no-speech': 'No speech detected',
  'permission-revoked': 'Microphone disconnected',
  disabled: 'Enable HUB mic & voice in Settings',
  disconnected: 'HUB disconnected',
  hidden: 'Voice paused',
};

function phaseLabel(phase: HandsFreePhase, inSpeech: boolean): string {
  switch (phase) {
    case 'connecting':
      return t('hubVoice.phase.connecting', undefined, 'Connecting…');
    case 'listening':
      return inSpeech
        ? t('hubVoice.phase.hearing', undefined, 'Hearing you…')
        : t('hubVoice.phase.listening', undefined, 'Listening');
    case 'finalizing':
      return t('hubVoice.phase.finalizing', undefined, 'Sending…');
    case 'thinking':
      return t('hubVoice.phase.thinking', undefined, 'Thinking…');
    case 'speaking':
      return t('hubVoice.phase.speaking', undefined, 'Speaking');
    case 'error':
      return t('hubVoice.phase.error', undefined, 'Voice error');
    default:
      return t('hubVoice.phase.idle', undefined, 'Voice mode');
  }
}

export function HubVoiceButton({
  connected,
  inTerminal,
  mood,
}: {
  connected: boolean;
  inTerminal: boolean;
  mood?: VoiceTone;
}) {
  useLocale();
  const controller = getHandsFreeVoice();
  const speaker = getChatVoice().speaker;
  const [talking, setTalking] = useState(speaker.speaking);
  useEffect(() => speaker.onChange(setTalking), [speaker]);
  const snap = useSyncExternalStore(controller.subscribe, controller.getSnapshot, controller.getSnapshot);
  const micEnabled = useGame((s) => s.settings.hubMic);
  const voiceEnabled = useGame((s) => s.settings.hubVoice);
  const open = useGame((s) => s.assistantOpen);
  const canStart = connected && micEnabled && voiceEnabled;

  useEffect(() => {
    controller.syncSettings();
  }, [controller, micEnabled, voiceEnabled]);

  useEffect(() => {
    if (!connected && snap.active) {
      controller.stop('disconnected');
    }
  }, [controller, connected, snap.active]);

  // Inside an IDE terminal we only render the control if voice mode is active or showing an error.
  if (inTerminal && !snap.active && snap.phase !== 'error') {
    return null;
  }

  const label = phaseLabel(snap.phase, snap.inSpeech);

  const errorMessage = snap.error
    ? t(`hubVoice.error.${snap.error}`, undefined, ERROR_FALLBACK[snap.error])
    : null;

  return (
    <>
      {errorMessage && (
        <div
          className={`hub-voice-error card${inTerminal ? ' is-in-terminal' : ''}`}
          role="alert"
          data-testid="hub-voice-error"
        >
          <span>{errorMessage}</span>
          <button
            type="button"
            className="hub-voice-error-close"
            aria-label={t('hubVoice.dismissErrorAria', undefined, 'Dismiss voice error')}
            onClick={() => controller.clearError()}
          >
            ✕
          </button>
        </div>
      )}
      {(!inTerminal || snap.active) && (
        <div
          className={`hub-voice-pill hv-console is-${snap.inSpeech ? 'hearing' : snap.active ? snap.phase : 'idle'}${inTerminal ? ' is-in-terminal' : ''}`}
          data-mood={talking ? speaker.tone : mood}
          data-talking={talking || undefined}
          data-testid={snap.active ? 'hub-voice-active' : undefined}
        >
          <button
            className="hv-chat"
            type="button"
            data-testid="assistant-toggle"
            aria-expanded={open}
            aria-label={
              connected
                ? t('assistant.askHubKey', undefined, 'Ask HUB (?)')
                : t('assistant.offlineAria', undefined, 'HUB Assistant offline')
            }
            title={
              connected
                ? t('assistant.askHubKey', undefined, 'Ask HUB (?)')
                : t('assistant.offlineTooltip', undefined, 'Assistant offline — start local ai-server to chat')
            }
            disabled={!connected}
            onClick={() => {
              useGame.setState((s) => ({ assistantOpen: !s.assistantOpen }));
              play('click');
            }}
          >
            <HubFace speaking={talking} level={snap.phase === 'listening' ? snap.level : 0} />
            {snap.active ? (
              <span className="hub-voice-state" aria-live="polite">
                <span className="hub-voice-state-label">{label}</span>
              </span>
            ) : (
              <span className="hv-title">
                {connected
                  ? t('assistant.askHub', undefined, 'Ask HUB')
                  : t('assistant.offlineShort', undefined, 'HUB Offline')}
                {connected && <kbd>?</kbd>}
              </span>
            )}
          </button>
          {snap.active ? (
            <button
              type="button"
              className="hub-voice-stop"
              data-testid="hub-voice-stop"
              aria-label={t('hubVoice.stopAria', undefined, 'Stop HUB voice mode / إيقاف الصوت')}
              title={t('hubVoice.stopTitle', undefined, 'Stop voice mode (release mic)')}
              onClick={() => {
                controller.stop();
                play('click');
              }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M2 16c-2-2-1-5 1-6q9-6 18 0c2 1 3 4 1 6l-4 1q-2 0-2-2l-.4-3q-3.6-1-7.2 0L8 15q0 2-2 2z" />
              </svg>
            </button>
          ) : (
            <button
              type="button"
              className="hv-call"
              data-testid="hub-voice-toggle"
              disabled={!canStart}
              aria-pressed={false}
              aria-label={
                canStart
                  ? t('hubVoice.startAria', undefined, 'Start hands-free HUB voice conversation / بدء محادثة صوتية')
                  : !connected
                    ? t('hubVoice.offlineAria', undefined, 'HUB voice offline')
                    : t('hubVoice.enableSettingsAria', undefined, 'Enable HUB mic and voice in Settings')
              }
              title={
                canStart
                  ? t('hubVoice.startTitle', undefined, 'Hands-free voice conversation with HUB')
                  : !connected
                    ? t('assistant.offlineTitle', undefined, 'HUB Assistant is offline')
                    : t('hubVoice.enableSettingsAria', undefined, 'Enable HUB mic and voice in Settings')
              }
              onClick={() => {
                play('click');
                void controller.start();
              }}
            >
              <svg width="24" height="24" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
                <path d="M4 10v4m4-8v12m4-15v18m4-14v10m4-7v4" />
              </svg>
            </button>
          )}
        </div>
      )}
    </>
  );
}

export function HubFace({ speaking, level }: { speaking: boolean; level: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const face = ref.current;
    if (!face) return;
    if (!speaking) {
      face.style.setProperty('--amplitude', String(level));
      return;
    }
    const speaker = getChatVoice().speaker;
    const timer = window.setInterval(() => {
      face.style.setProperty('--amplitude', String(speaker.outputLevel()));
    }, 50);
    return () => window.clearInterval(timer);
  }, [speaking, level]);
  return (
    <span className="hv-face" ref={ref} aria-hidden="true">
      <svg className="hv-bot" viewBox="0 0 100 94" aria-hidden="true" fill="none" stroke="var(--hv-ink)" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
        <g className="hv-head">
          <path d="M54 24 65 9" />
          <circle cx="66" cy="9" r="5.5" fill="var(--signal)" />
          <rect x="4" y="38" width="92" height="29" rx="10" fill="var(--hv-ear)" />
          <path d="M5 48h90" stroke="var(--hv-shine)" strokeWidth="2" />
          <rect x="13" y="20" width="74" height="61" rx="23" fill="var(--hv-shade)" />
          <rect x="13" y="17" width="74" height="58" rx="22" fill="var(--hv-shell)" />
          <path d="M24 28Q29 22 39 22h19" stroke="white" />
          <rect x="20" y="29" width="60" height="40" rx="16" fill="var(--hv-screen)" />
          <path d="M25 44Q26 34 39 34h21" stroke="var(--hv-reflection)" strokeWidth="3" />
          <g className="hv-gaze" fill="var(--signal)" stroke="none">
            <g className="hv-eyes"><rect x="32" y="39" width="8" height="15" rx="4" /><rect x="60" y="39" width="8" height="15" rx="4" /></g>
            <path className="hv-smile-eyes" d="M30 48q6-12 12 0m16 0q6-12 12 0" stroke="var(--signal)" strokeWidth="4" fill="none" />
            <path d="M27 56h5m36 0h5" stroke="var(--hv-cheek)" strokeWidth="3" />
            <path className="hv-mouth" d="M43 56q7 6 14 0q-7 12-14 0" stroke="var(--signal)" strokeWidth="1.5" />
          </g>
          <path d="M44 23h12" stroke="var(--hv-vent)" strokeWidth="2.5" />
        </g>
      </svg>
      <span className="hv-signal"><i /><i /><i /><i /><i /><i /><i /></span>
    </span>
  );
}
