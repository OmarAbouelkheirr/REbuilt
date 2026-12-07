export type GraphicsQualityPreset = 'low' | 'medium' | 'high';

export interface GraphicsQualityConfig {
  id: GraphicsQualityPreset;
  label: string;
  dpr: number | [number, number];
  shadowMapSize: number;
  shadowExtent: number;
  softShadows: boolean;
  terrainSegments: number;
  terrainMacroBlend: boolean;
  terrainNormalMap: boolean;
  anisotropy: number;
  outlineScope: 'none' | 'hero' | 'all';
  foliageLod1Dist: number;
  foliageCullDist: number;
  charNearDist: number;
  charMidDist: number;
  charCullDist: number;
  buildingDynDist: number;
  maxParticles: number;
}

export const GRAPHICS_PRESETS: Record<GraphicsQualityPreset, GraphicsQualityConfig> = {
  low: {
    id: 'low',
    label: 'Low',
    dpr: 1,
    shadowMapSize: 768,
    shadowExtent: 58,
    softShadows: false,
    terrainSegments: 96,
    terrainMacroBlend: false,
    terrainNormalMap: false,
    anisotropy: 1,
    outlineScope: 'hero',
    foliageLod1Dist: 65,
    foliageCullDist: 165,
    charNearDist: 28,
    charMidDist: 65,
    charCullDist: 105,
    buildingDynDist: 85,
    maxParticles: 70,
  },
  medium: {
    id: 'medium',
    label: 'Medium',
    dpr: [1, 1.15],
    shadowMapSize: 1024,
    shadowExtent: 76,
    softShadows: true,
    terrainSegments: 128,
    terrainMacroBlend: false,
    terrainNormalMap: true,
    anisotropy: 2,
    outlineScope: 'hero',
    foliageLod1Dist: 95,
    foliageCullDist: 235,
    charNearDist: 38,
    charMidDist: 85,
    charCullDist: 135,
    buildingDynDist: 115,
    maxParticles: 140,
  },
  high: {
    id: 'high',
    label: 'High',
    dpr: [1, 1.5],
    shadowMapSize: 1536,
    shadowExtent: 92,
    softShadows: true,
    terrainSegments: 160,
    terrainMacroBlend: true,
    terrainNormalMap: true,
    anisotropy: 4,
    outlineScope: 'all',
    foliageLod1Dist: 135,
    foliageCullDist: 340,
    charNearDist: 46,
    charMidDist: 100,
    charCullDist: 175,
    buildingDynDist: 145,
    maxParticles: 240,
  },
};

export function resolveInitialGraphicsPreset(): GraphicsQualityPreset {
  if (typeof window === 'undefined') return 'high';
  const q = new URLSearchParams(window.location.search).get('quality');
  if (q === 'low' || q === 'medium' || q === 'high') return q;
  try {
    const saved = window.localStorage.getItem('reboot-quality-preset');
    if (saved === 'low' || saved === 'medium' || saved === 'high') return saved;
  } catch {
    // Ignore storage errors in sandboxed contexts
  }
  return 'high';
}
