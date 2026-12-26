/**
 * First-run learner onboarding flow (GAME-2).
 * Shown on newGame() before ChapterBriefCard so HUB can greet the player,
 * learn their name, age band, and coding experience — without requiring an LLM.
 */
import { useEffect, useState } from 'react';
import { getAssistantBridge } from '../../assistant/assistantBridge';
import {
  AGE_BAND_OPTIONS,
  EXPERIENCE_OPTIONS,
  MAX_PLAYER_NAME_LENGTH,
  sanitizePlayerName,
  type AgeBand,
  type Experience,
} from '../../assistant/profile';
import { play } from '../../audio/sfx';
import { useI18n } from '../../i18n';
import { useGame } from '../../store';
import { Badge } from './Hud';

type Step = 0 | 1 | 2;

const ONBOARDING_DONE_KEY = 'reboot-onboarding-done-v1';

function isOnboardingDone(): boolean {
  try {
    return window.localStorage.getItem(ONBOARDING_DONE_KEY) === '1';
  } catch {
    return false;
  }
}

function markOnboardingDone(): void {
  try {
    window.localStorage.setItem(ONBOARDING_DONE_KEY, '1');
  } catch {
    // storage may be unavailable
  }
}

export function Onboarding() {
  const { t } = useI18n();
  const open = useGame((s) => s.onboardingOpen);
  const cinematic = useGame((s) => s.cinematic);
  const minigame = useGame((s) => s.minigame);
  const existing = useGame((s) => s.profile);
  const updateProfile = useGame((s) => s.updateProfile);

  const [step, setStep] = useState<Step>(0);
  const [nameInput, setNameInput] = useState(existing.name ?? '');
  const [ageBand, setAgeBand] = useState<AgeBand | null>(existing.age_band);

  useEffect(() => {
    if (open && isOnboardingDone()) {
      useGame.setState({ onboardingOpen: false });
    }
  }, [open]);

  if (!open || cinematic || minigame || isOnboardingDone()) return null;

  const finish = (finalExp: Experience | null) => {
    markOnboardingDone();
    updateProfile({
      name: sanitizePlayerName(nameInput),
      age_band: ageBand,
      experience: finalExp,
    });
    getAssistantBridge().sendHello();
    useGame.setState({ onboardingOpen: false, briefOpen: false });
    play('click');
  };

  const skipAll = () => {
    markOnboardingDone();
    useGame.setState({ onboardingOpen: false, briefOpen: false });
    play('click');
  };

  return (
    <div className="chapter-scrim onboarding-scrim" data-testid="onboarding-modal">
      <section className="card onboarding-card" role="dialog" aria-modal="true" aria-label={t('onboarding.aria')}>
        <header className="onboarding-head">
          <Badge speaker="hub" />
          <div>
            <strong>HUB</strong>
            <small className="muted">{t('onboarding.subtitle', { step: step + 1 })}</small>
          </div>
          <button
            type="button"
            className="kit kit-steel onboarding-skip-all"
            data-testid="onboarding-skip-all"
            onClick={skipAll}
          >
            {t('onboarding.skipAll')}
          </button>
        </header>

        {step === 0 && (
          <form
            className="onboarding-body"
            onSubmit={(e) => {
              e.preventDefault();
              play('click');
              setStep(1);
            }}
          >
            <p className="onboarding-prompt">{t('onboarding.step0Prompt')}</p>
            <input
              type="text"
              className="onboarding-input"
              data-testid="onboarding-name-input"
              dir="auto"
              autoFocus
              maxLength={MAX_PLAYER_NAME_LENGTH}
              placeholder={t('onboarding.namePlaceholder')}
              value={nameInput}
              onChange={(e) => setNameInput(e.target.value)}
            />
            <div className="onboarding-actions">
              <button
                type="button"
                className="kit kit-steel"
                data-testid="onboarding-skip"
                onClick={() => {
                  setNameInput('');
                  play('click');
                  setStep(1);
                }}
              >
                {t('common.skip')}
              </button>
              <button type="submit" className="kit kit-amber" data-testid="onboarding-next">
                {t('onboarding.next')}
              </button>
            </div>
          </form>
        )}

        {step === 1 && (
          <div className="onboarding-body">
            <p className="onboarding-prompt">
              {sanitizePlayerName(nameInput)
                ? t('onboarding.step1PromptNamed', { name: sanitizePlayerName(nameInput) })
                : t('onboarding.step1PromptAnon')}
            </p>
            <div className="onboarding-choices">
              {AGE_BAND_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className={`kit ${ageBand === opt.value ? 'kit-amber' : 'kit-cream'}`}
                  data-testid={`onboarding-age-${opt.value}`}
                  onClick={() => {
                    setAgeBand(opt.value);
                    play('click');
                    setStep(2);
                  }}
                >
                  {t(`profile.age.${opt.value}`, undefined, opt.label)}
                </button>
              ))}
            </div>
            <div className="onboarding-actions">
              <button
                type="button"
                className="kit kit-steel"
                data-testid="onboarding-skip"
                onClick={() => {
                  setAgeBand(null);
                  play('click');
                  setStep(2);
                }}
              >
                {t('common.skip')}
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="onboarding-body">
            <p className="onboarding-prompt">{t('onboarding.step2Prompt')}</p>
            <div className="onboarding-choices">
              {EXPERIENCE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className="kit kit-cream"
                  data-testid={`onboarding-exp-${opt.value}`}
                  onClick={() => finish(opt.value)}
                >
                  {t(`profile.exp.${opt.value}`, undefined, opt.label)}
                </button>
              ))}
            </div>
            <div className="onboarding-actions">
              <button
                type="button"
                className="kit kit-steel"
                data-testid="onboarding-skip"
                onClick={() => finish(null)}
              >
                {t('common.skip')}
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
