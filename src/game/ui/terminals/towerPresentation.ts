import type { LearnerProfile } from '../../assistant/profile';
import { t } from '../../i18n';

/**
 * Non-cryptographic status states of the Comm Tower (Chapter 8).
 * This module intentionally handles only presentation, accessible navigation,
 * and age-appropriate wording around the existing tower activity.
 */
export type TowerState = 'build-power' | 'wait-night' | 'signal-ready' | 'arrival-dawn';
export type TowerAudience = 'kid' | 'teen' | 'experienced';

export interface TowerStepSpec {
  state: TowerState;
  label: string;
}

export interface TowerPresentation {
  audience: TowerAudience;
  state: TowerState;
  badge: string;
  headline: string;
  detail: string;
  actionLabel: string | null;
  steps: ReadonlyArray<TowerStepSpec & { done: boolean; current: boolean }>;
}

const STEP_LABELS: Readonly<Record<TowerAudience, ReadonlyArray<TowerStepSpec>>> = {
  kid: [
    { state: 'build-power', label: 'Power tower' },
    { state: 'wait-night', label: 'Wait for night' },
    { state: 'signal-ready', label: 'Check radio' },
    { state: 'arrival-dawn', label: 'Meet at dawn' },
  ],
  teen: [
    { state: 'build-power', label: 'Build & power' },
    { state: 'wait-night', label: 'Wait for night' },
    { state: 'signal-ready', label: 'Open signal' },
    { state: 'arrival-dawn', label: 'Arrival at dawn' },
  ],
  experienced: [
    { state: 'build-power', label: 'Online' },
    { state: 'wait-night', label: 'Night window' },
    { state: 'signal-ready', label: 'Signal rx' },
    { state: 'arrival-dawn', label: 'Dawn arrival' },
  ],
};

const COPY: Readonly<
  Record<
    TowerAudience,
    Readonly<Record<TowerState, { headline: string; detail: string; actionLabel: string | null }>>
  >
> = {
  kid: {
    'build-power': {
      headline: 'Let’s get the tower turned on!',
      detail: 'Finish building the Comm Tower and make sure it has power.',
      actionLabel: null,
    },
    'wait-night': {
      headline: 'Quiet right now — signals come at night.',
      detail: 'Use Skip to night when you are ready to listen.',
      actionLabel: 'Skip to night',
    },
    'signal-ready': {
      headline: 'A radio signal is here!',
      detail: 'Open the radio window when you are ready to take a look.',
      actionLabel: 'Open signal',
    },
    'arrival-dawn': {
      headline: 'Someone heard us and is on the way!',
      detail: 'Fast-forward to morning to welcome the newcomer at dawn.',
      actionLabel: 'Skip to morning',
    },
  },
  teen: {
    'build-power': {
      headline: 'Tower needs power to go online.',
      detail: 'Complete construction and supply power so the tower can listen after sunset.',
      actionLabel: null,
    },
    'wait-night': {
      headline: 'Waiting for the night window.',
      detail: 'Incoming transmissions only arrive at night. Skip ahead when ready.',
      actionLabel: 'Skip to night',
    },
    'signal-ready': {
      headline: 'Incoming signal available.',
      detail: 'Open the tower activity to inspect tonight’s transmission.',
      actionLabel: 'Decode signal',
    },
    'arrival-dawn': {
      headline: 'Transmission complete — arrival at dawn.',
      detail: 'The newcomer arrives in the morning. Skip to morning or let camp run.',
      actionLabel: 'Newcomer at dawn',
    },
  },
  experienced: {
    'build-power': {
      headline: 'Comm Tower offline.',
      detail: 'Requires completed construction and steady grid power.',
      actionLabel: null,
    },
    'wait-night': {
      headline: 'Standby until nightfall.',
      detail: 'Receiver window opens at night. Advance time when ready.',
      actionLabel: 'Skip to night',
    },
    'signal-ready': {
      headline: 'Signal available.',
      detail: 'Open the Comm Tower receiver.',
      actionLabel: 'Decode signal',
    },
    'arrival-dawn': {
      headline: 'Tonight’s session complete.',
      detail: 'Newcomer scheduled for dawn arrival.',
      actionLabel: 'Skip to morning',
    },
  },
};

export function towerAudience(profile?: LearnerProfile | null): TowerAudience {
  if (profile?.experience === 'programmer' || profile?.experience === 'knows_language') {
    return 'experienced';
  }
  if (profile?.age_band === 'under_10') return 'kid';
  if (profile?.age_band === '18_plus') return 'experienced';
  return 'teen';
}

export function resolveTowerState(status: {
  operational: boolean;
  powered: boolean;
  signalReady: boolean;
  doneTonight: boolean;
}): TowerState {
  if (!status.operational || !status.powered) return 'build-power';
  if (status.signalReady) return 'signal-ready';
  if (status.doneTonight) return 'arrival-dawn';
  return 'wait-night';
}

export function buildTowerPresentation(
  profile: LearnerProfile | null | undefined,
  status: {
    operational: boolean;
    powered: boolean;
    signalReady: boolean;
    doneTonight: boolean;
  },
): TowerPresentation {
  const audience = towerAudience(profile);
  const state = resolveTowerState(status);
  const copy = COPY[audience][state];
  const order: TowerState[] = ['build-power', 'wait-night', 'signal-ready', 'arrival-dawn'];
  const activeIdx = order.indexOf(state);
  const badge = t(
    `tower.badge.${audience}`,
    undefined,
    audience === 'kid' ? 'Radio Tower' : audience === 'teen' ? 'Comm Tower · Status' : 'COMMS · STATUS',
  );

  return {
    audience,
    state,
    badge,
    headline: t(`tower.${audience}.${state}.headline`, undefined, copy.headline),
    detail: t(`tower.${audience}.${state}.detail`, undefined, copy.detail),
    actionLabel: copy.actionLabel
      ? t(`tower.${audience}.${state}.action`, undefined, copy.actionLabel)
      : null,
    steps: STEP_LABELS[audience].map((step, i) => ({
      ...step,
      label: t(`tower.step.${audience}.${step.state}`, undefined, step.label),
      done: i < activeIdx,
      current: i === activeIdx,
    })),
  };
}
