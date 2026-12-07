import type { DialogueLine } from '../sim/types';

export interface CastMember {
  speaker: DialogueLine['speaker'];
  name: string;
  role: string;
  /** Catalog asset id of the 3D model (portraits are rendered from it). */
  model: string;
  /** UI color key from the UI theme. */
  color: 'cyan' | 'amber' | 'teal' | 'blue' | 'rust' | 'violet';
}

/**
 * Story cast. Models reuse the Phase 3 character set (Gate 2 review pending; D-07 decides the final style).
 * The protagonist's name is still open (design §13), so the hero is shown as "You".
 */
export const CAST: Record<DialogueLine['speaker'], CastMember> = {
  hero: {
    speaker: 'hero',
    name: 'You',
    role: 'Former MERIDIAN engineer',
    model: 'p3-programmer-hero',
    color: 'amber',
  },
  hub: { speaker: 'hub', name: 'HUB', role: 'Settlement helper', model: '', color: 'cyan' },
  mara: {
    speaker: 'mara',
    name: 'Mara',
    role: 'Builder, leads the survivors',
    model: 'p3-worker-builder-female',
    color: 'blue',
  },
  teo: { speaker: 'teo', name: 'Teo', role: 'Technician', model: 'p3-worker-technician', color: 'teal' },
  ruth: {
    speaker: 'ruth',
    name: 'Ruth',
    role: 'Former teacher',
    model: 'p3-survivor-elder',
    color: 'violet',
  },
  settler: {
    speaker: 'settler',
    name: 'Settler',
    role: 'Survivor',
    model: 'p3-survivor-male',
    color: 'blue',
  },
};

/** Generic settler models, cycled for new arrivals. */
export const SETTLER_MODELS = [
  'p3-survivor-male',
  'p3-survivor-female',
  'p3-survivor-punk-female',
  'p3-worker-builder',
  'p3-medic-female',
  'p3-scout-female',
  'p3-mechanic-punk',
  'p3-operator-female',
];

export const SETTLER_NAMES = [
  'Ilyas',
  'June',
  'Sami',
  'Noor',
  'Petra',
  'Odin',
  'Lena',
  'Karim',
  'Hana',
  'Bo',
  'Yara',
  'Felix',
  'Amira',
  'Tomas',
];
