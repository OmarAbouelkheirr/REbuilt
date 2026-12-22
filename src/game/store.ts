import { create } from 'zustand';
import type { GraphicsQualityPreset } from '../style/graphicsPresets';
import { resolveInitialGraphicsPreset } from '../style/graphicsPresets';
import {
  loadStoredProfile,
  normalizeProfile,
  saveStoredProfile,
  type LearnerProfile,
} from './assistant/profile';
import {
  isValidCodeLanguage,
  isValidLocale,
  setAgeBand,
  setCodeLanguage,
  setLocale,
  type CodeLanguage,
  type Locale,
} from './i18n';
import type { CampaignDirector, HighlightId } from './content/missions';
import type { BeforeAfterSummary } from './content/workOrders';
import type { BuildingType } from './sim/defs';
import type { DialogueLine, EntityRef, I18nVars } from './sim/types';
import type { GameWorld } from './sim/world';

export type Panel = 'library' | 'programs' | 'build' | 'report' | 'settings' | 'pause' | 'requests' | 'parent-report' | null;

export interface Toast {
  id: number;
  text: string;
  tone: 'info' | 'good' | 'warn';
  at: number;
  key?: string;
  vars?: I18nVars;
  /** Optional live renderer for dynamic toasts so switching UI language re-translates active toasts. */
  render?: () => string;
}

export interface Floater {
  id: number;
  x: number;
  z: number;
  text: string;
  color: string;
  born: number;
}

export interface Settings {
  textScale: number;
  reducedMotion: boolean;
  volume: number;
  quality: GraphicsQualityPreset;
  leftDragPan: boolean;
  edgeScroll: boolean;
  dyslexicFont: boolean;
  /** Shorten ConceptCard replay delay for experienced coders. */
  briefConceptCards?: boolean;
  /** HUB speaks its story lines and nudges aloud (text always stays on screen). */
  hubVoice: boolean;
  /** HUB also reads replies to typed questions aloud (spoken questions always get a spoken reply). */
  hubChatVoice: boolean;
  /** Show the mic button so the player can talk to HUB. */
  hubMic: boolean;
  locale: Locale;
  codeLanguage: CodeLanguage;
}

const SETTINGS_KEY = 'reboot-game-settings';

function loadSettings(): Settings {
  const defaults: Settings = {
    textScale: 1,
    reducedMotion: false,
    volume: 0.7,
    quality: resolveInitialGraphicsPreset(),
    leftDragPan: true,
    edgeScroll: false,
    dyslexicFont: false,
    hubVoice: true,
    hubChatVoice: false,
    hubMic: true,
    locale: 'en',
    codeLanguage: 'en',
  };
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) {
      setLocale(defaults.locale);
      setCodeLanguage(defaults.codeLanguage);
      return defaults;
    }
    const parsed = JSON.parse(raw) as Partial<Settings>;
    const merged: Settings = {
      ...defaults,
      ...parsed,
      locale: isValidLocale(parsed.locale) ? parsed.locale : defaults.locale,
      codeLanguage: isValidCodeLanguage(parsed.codeLanguage) ? parsed.codeLanguage : defaults.codeLanguage,
    };
    setLocale(merged.locale);
    setCodeLanguage(merged.codeLanguage);
    return merged;
  } catch {
    setLocale(defaults.locale);
    setCodeLanguage(defaults.codeLanguage);
    return defaults;
  }
}

export interface Cinematic {
  kind: 'film' | 'opening' | 'hub-boot';
  started: number;
  duration: number;
}

export interface ChapterCompleteNotice {
  missionId: string;
  number: string;
  act: string;
  title: string;
  giver: DialogueLine['speaker'];
  learn: string;
  objectives: string[];
  outro: DialogueLine[];
  next?: { number: string; act: string; title: string };
  completedAt: number;
}

export interface GameStore {
  screen: 'title' | 'game' | 'journey';
  world: GameWorld | null;
  director: CampaignDirector | null;
  /** Bumped a few times per second so HUD panels re-read the mutable simulation. */
  version: number;
  speed: 1 | 2 | 3;
  selection: EntityRef | null;
  /** Machine whose code is open in the terminal. */
  terminalMachineId: string | null;
  /** Programmable building whose code is open in the building terminal. */
  terminalBuildingId: string | null;
  /** Nadia's orders editor (Chapter 9). */
  ordersOpen: boolean;
  panel: Panel;
  libraryEntry: string | null;
  placing: { type: BuildingType; rot: number; moveId?: string } | null;
  /** Build card a goal asked for (pulses in the Build menu). */
  buildHighlight: BuildingType | null;
  /** Guided startup or radio decoding mini-game currently open. */
  minigame: 'hub' | 'generator' | 'radio' | null;
  /** Fast-forwarding the camp until night or morning (the ⏭ button); null when running normally. */
  skipTo: 'night' | 'morning' | null;
  /** Programs open as text instead of cards (once text editing is unlocked). */
  codeTextMode: boolean;
  /** The code Toolbox beside the code panel. */
  toolboxOpen: boolean;
  /** Global live log console open. */
  consoleOpen: boolean;
  /** AI Assistant chat drawer open. */
  assistantOpen: boolean;
  /** Toggleable judge/dev AI Trace panel. */
  aiTraceOpen: boolean;
  /** Before/after summary card shown once when a work order completes live. */
  beforeAfterCard: BeforeAfterSummary | null;
  /** First-run learner onboarding modal open (shown before ChapterBriefCard on newGame). */
  onboardingOpen: boolean;
  /** Learner profile (name, age band, coding experience). */
  profile: LearnerProfile;
  toasts: Toast[];
  floaters: Floater[];
  unlockBanner: { entryId: string; at: number } | null;
  cameraFocus: { x: number; z: number; ts: number } | null;
  /** Temporary assistant highlight on one line of the open code editor. */
  assistantHighlightLine: {
    line: number;
    ts: number;
    machineId: string | null;
    buildingId: string | null;
    orders: boolean;
  } | null;
  /** Temporary coach pulse on a HUD control, cleared when `until` passes. */
  assistantCoachHighlight: { element: HighlightId; until: number } | null;
  cinematic: Cinematic | null;
  /** Rewind cursor: index into the open machine's execution history (null = live). */
  rewindIndex: number | null;
  /** Inserts text at the editor cursor (set by the terminal while it's open). */
  editorInsert: ((text: string) => void) | null;
  /** Ground point under the cursor (for placement). */
  pointer: { x: number; z: number } | null;
  lastOrder: { x: number; z: number; at: number; color: string } | null;
  /** Whether the Chapter Brief card is explicitly open. */
  briefOpen: boolean;
  /** Celebration/transition card shown when a chapter is completed. */
  chapterComplete: ChapterCompleteNotice | null;
  /** True while ConceptCard modal is actively displayed (after its watch delay). */
  conceptCardOpen: boolean;
  /** True when the player chose "Stay in Valley" to defer the next chapter's brief. */
  offerDeferred: boolean;
  /** One-line hint shown after clicking "Show on Map". */
  mapHint: { text: string; at: number } | null;
  /** World marker for the current objective. */
  objectiveTarget: EntityRef | null;
  settings: Settings;
  set: (patch: Partial<GameStore>) => void;
  bump: () => void;
  toast: (text: string, tone?: Toast['tone'], key?: string, vars?: I18nVars, render?: () => string) => void;
  floater: (x: number, z: number, text: string, color: string) => void;
  updateSettings: (patch: Partial<Settings>) => void;
  updateProfile: (patch: Partial<LearnerProfile>) => void;
}

let toastId = 1;

function loadInitialProfile(): LearnerProfile {
  const loaded = loadStoredProfile();
  setAgeBand(loaded.age_band);
  return loaded;
}

export const useGame = create<GameStore>()((set, get) => ({
  screen: 'title',
  world: null,
  director: null,
  version: 0,
  speed: 1,
  selection: null,
  terminalMachineId: null,
  terminalBuildingId: null,
  ordersOpen: false,
  panel: null,
  libraryEntry: null,
  placing: null,
  buildHighlight: null,
  minigame: null,
  skipTo: null,
  codeTextMode: false,
  toolboxOpen: false,
  consoleOpen: false,
  assistantOpen: false,
  onboardingOpen: false,
  aiTraceOpen: false,
  beforeAfterCard: null,
  profile: loadInitialProfile(),
  toasts: [],
  floaters: [],
  unlockBanner: null,
  cameraFocus: null,
  assistantHighlightLine: null,
  assistantCoachHighlight: null,
  cinematic: null,
  rewindIndex: null,
  editorInsert: null,
  pointer: null,
  lastOrder: null,
  briefOpen: false,
  chapterComplete: null,
  conceptCardOpen: false,
  offerDeferred: false,
  mapHint: null,
  objectiveTarget: null,
  settings: loadSettings(),
  set: (patch) => set(patch),
  bump: () => set((s) => ({ version: s.version + 1 })),
  toast: (text, tone = 'info', key, vars, render) => {
    const now = performance.now();
    const cur = get().toasts;
    // Max 1 visible toast at a time, 3s lifetime, no duplicate active text.
    if (cur.some((x) => x.text === text && now - x.at < 3000)) return;
    const t: Toast = { id: toastId++, text, tone, at: now, key, vars, render };
    set({ toasts: [t] });
  },
  floater: (x, z, text, color) => {
    const now = performance.now();
    set((s) => ({
      floaters: [
        ...s.floaters.filter((f) => now - f.born < 1800).slice(-24),
        { id: toastId++, x, z, text, color, born: now },
      ],
    }));
  },
  updateSettings: (patch) => {
    const next = { ...get().settings, ...patch };
    if (!isValidLocale(next.locale)) next.locale = 'en';
    if (!isValidCodeLanguage(next.codeLanguage)) next.codeLanguage = 'en';
    setLocale(next.locale);
    setCodeLanguage(next.codeLanguage);
    try {
      window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
      window.localStorage.setItem('reboot-quality-preset', next.quality);
    } catch {
      // storage may be unavailable
    }
    set({ settings: next });
  },
  updateProfile: (patch) => {
    const next = saveStoredProfile(normalizeProfile({ ...get().profile, ...patch }));
    setAgeBand(next.age_band);
    const w = get().world;
    if (w) w.voiceContext.ageBand = next.age_band;
    set({ profile: next });
  },
}));
