import { useEffect } from 'react';
import { useGame } from '../store';
import { getHubVoice, type VoiceLang } from './hubVoice';

/**
 * Speak HUB clips while `key` stays the same. A new key replaces the line, and null
 * (or unmounting) stops it. Volume and the HUB voice setting apply live.
 */
export function useHubSpeech(
  ids: Array<string | null | undefined>,
  key: string | null,
  lang: VoiceLang = 'en',
): void {
  const volume = useGame((s) => s.settings.volume);
  const enabled = useGame((s) => s.settings.hubVoice);
  const idList = ids.join('|');

  useEffect(() => {
    if (!key) return;
    const playable = idList.split('|').filter(Boolean);
    if (playable.length === 0) return;
    const voice = getHubVoice();
    const { settings, profile } = useGame.getState();
    const token = voice.speak(playable, {
      lang,
      ageBand: profile?.age_band ?? null,
      volume: settings.volume,
      enabled: settings.hubVoice,
    });
    return () => voice.stop(token);
  }, [key, lang, idList]);

  useEffect(() => {
    if (!enabled) getHubVoice().stop();
    else getHubVoice().setVolume(volume);
  }, [volume, enabled]);
}
