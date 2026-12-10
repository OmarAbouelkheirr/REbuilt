/**
 * First-run learner onboarding flow (GAME-2).
 * Shown on newGame() before ChapterBriefCard so HUB can greet the player,
 * learn their name, age band, and coding experience — without requiring an LLM.
 */
import { useState } from 'react';
import { getAssistantBridge } from '../assistant/assistantBridge';
import {
  AGE_BAND_OPTIONS,
  EXPERIENCE_OPTIONS,
  MAX_PLAYER_NAME_LENGTH,
  sanitizePlayerName,
  type AgeBand,
  type Experience,
} from '../assistant/profile';
import { play } from '../audio/sfx';
import { useGame } from '../store';
import { Badge } from './Hud';

type Step = 0 | 1 | 2;

export function Onboarding() {
  const open = useGame((s) => s.onboardingOpen);
  const cinematic = useGame((s) => s.cinematic);
  const existing = useGame((s) => s.profile);
  const updateProfile = useGame((s) => s.updateProfile);

  const [step, setStep] = useState<Step>(0);
  const [nameInput, setNameInput] = useState(existing.name ?? '');
  const [ageBand, setAgeBand] = useState<AgeBand | null>(existing.age_band);

  if (!open || cinematic) return null;

  const finish = (finalExp: Experience | null) => {
    updateProfile({
      name: sanitizePlayerName(nameInput),
      age_band: ageBand,
      experience: finalExp,
    });
    getAssistantBridge().sendHello();
    useGame.setState({ onboardingOpen: false, briefOpen: true });
    play('click');
  };

  const skipAll = () => {
    useGame.setState({ onboardingOpen: false, briefOpen: true });
    play('click');
  };

  return (
    <div className="chapter-scrim onboarding-scrim" data-testid="onboarding-modal">
      <section className="card onboarding-card" role="dialog" aria-modal="true" aria-label="Meet HUB">
        <header className="onboarding-head">
          <Badge speaker="hub" />
          <div>
            <strong>HUB</strong>
            <small className="muted">Settlement Helper · Step {step + 1} of 3</small>
          </div>
          <button
            type="button"
            className="kit kit-steel onboarding-skip-all"
            data-testid="onboarding-skip-all"
            onClick={skipAll}
          >
            Skip all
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
            <p className="onboarding-prompt">
              Signal locked! I’m HUB, the camp’s maintenance helper. I’m running on your wrist terminal until
              the Central Hub has power again. What should I call you?
            </p>
            <input
              type="text"
              className="onboarding-input"
              data-testid="onboarding-name-input"
              dir="auto"
              autoFocus
              maxLength={MAX_PLAYER_NAME_LENGTH}
              placeholder="Your name (optional, max 20 chars)…"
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
                Skip
              </button>
              <button type="submit" className="kit kit-amber" data-testid="onboarding-next">
                Next
              </button>
            </div>
          </form>
        )}

        {step === 1 && (
          <div className="onboarding-body">
            <p className="onboarding-prompt">
              {sanitizePlayerName(nameInput)
                ? `Good to meet you, ${sanitizePlayerName(nameInput)}! How old are you? This helps me match my explanations.`
                : 'How old are you? This helps me match my explanations.'}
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
                  {opt.label}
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
                Skip
              </button>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="onboarding-body">
            <p className="onboarding-prompt">Last question — have you written code before?</p>
            <div className="onboarding-choices">
              {EXPERIENCE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  className="kit kit-cream"
                  data-testid={`onboarding-exp-${opt.value}`}
                  onClick={() => finish(opt.value)}
                >
                  {opt.label}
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
                Skip
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
