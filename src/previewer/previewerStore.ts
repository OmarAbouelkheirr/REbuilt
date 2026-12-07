import { create } from 'zustand';
import { STYLE_TOKENS } from '../style/tokens';
import { resolveInitialGraphicsPreset, type GraphicsQualityPreset } from '../style/graphicsPresets';
import { WORLD_LOCATIONS, type AssetVisualState, type WorldLocationId } from './sceneOptions';
import type { CameraPreset } from './types';
import type { SelectedEntityRef } from '../world/LivingWorldScene';

/** React-style setter: accepts a value or an updater function. */
export type StateSetter<T> = (next: T | ((prev: T) => T)) => void;

/** Previewer UI state (T4). Initial values reproduce the previous URL-flag behavior exactly. */
export interface PreviewerState {
  selectedId: string | null;
  mode: 'single' | 'combined' | 'world';
  worldLocation: WorldLocationId;
  categoryFilter: string;
  phaseFilter: string;
  statusFilter: string;
  search: string;
  preset: CameraPreset;
  presetTrigger: number;
  showGrid: boolean;
  showScaleRefs: boolean;
  showOutline: boolean;
  showGraybox: boolean;
  showLivingWorld: boolean;
  showPhase2Preview: boolean;
  showPhase3Preview: boolean;
  selectedEntity: SelectedEntityRef | null;
  simPaused: boolean;
  simSpeed: 1 | 2;
  qualityPreset: GraphicsQualityPreset;
  cameraFocusTarget: { x: number; z: number; ts: number } | null;
  showReferenceCandidates: boolean;
  visualState: AssetVisualState;
  activeClip: string | null;
  availableClips: string[];
  turntable: boolean;
  showSideBySide: boolean;
}

type Setters = {
  [K in keyof PreviewerState as `set${Capitalize<K & string>}`]: StateSetter<PreviewerState[K]>;
};

export type PreviewerStore = PreviewerState & Setters;

function readInitialState(): PreviewerState {
  const params = new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search);
  const m = params.get('mode');
  const loc = params.get('loc') as WorldLocationId | null;
  const s = params.get('state');
  return {
    selectedId: null,
    mode: params.get('previewGlb')
      ? 'single'
      : m === 'single' || m === 'combined' || m === 'world'
        ? m
        : 'world',
    worldLocation: loc && loc in WORLD_LOCATIONS ? loc : 'central',
    categoryFilter: 'all',
    phaseFilter: 'all',
    statusFilter: 'all',
    search: '',
    preset: 'iso-fr',
    presetTrigger: 0,
    showGrid: true,
    showScaleRefs: true,
    showOutline: STYLE_TOKENS.outline.enabledByDefault,
    showGraybox: params.get('graybox') === '1',
    showLivingWorld: params.get('clean') !== '1',
    showPhase2Preview: params.get('p2preview') === '1',
    showPhase3Preview: params.get('p3preview') === '1',
    selectedEntity: { kind: 'unit', id: 'hero-1' },
    simPaused: false,
    simSpeed: 1,
    qualityPreset: resolveInitialGraphicsPreset(),
    cameraFocusTarget: null,
    showReferenceCandidates: false,
    visualState:
      s === 'operational' || s === 'inactive' || s === 'damaged' || s === 'construction' ? s : 'operational',
    activeClip: params.get('clip'),
    availableClips: [],
    turntable: false,
    showSideBySide: true,
  };
}

export const usePreviewerStore = create<PreviewerStore>()((set) => {
  const initial = readInitialState();
  const setters = {} as Record<string, StateSetter<unknown>>;
  for (const key of Object.keys(initial) as Array<keyof PreviewerState>) {
    const name = `set${key.charAt(0).toUpperCase()}${key.slice(1)}`;
    setters[name] = (next) =>
      set((state) => ({
        [key]: typeof next === 'function' ? (next as (prev: unknown) => unknown)(state[key]) : next,
      }));
  }
  return { ...initial, ...(setters as unknown as Setters) };
});
