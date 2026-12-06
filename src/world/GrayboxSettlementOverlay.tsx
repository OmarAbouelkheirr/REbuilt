import { useMemo } from 'react';
import * as THREE from 'three';
import { STYLE_TOKENS } from '../style/tokens';
import { GRAYBOX_SETTLEMENT_LAYOUT, type GrayboxBuildingSpec } from './mapGrid';
import { sampleWorldHeight } from './mapTerrain';

const CATEGORY_COLORS: Record<GrayboxBuildingSpec['category'], { body: string; accent: string }> = {
  'hero-hub': {
    body: STYLE_TOKENS.palette['concrete-light'].hex,
    accent: STYLE_TOKENS.palette['tech-cyan'].hex,
  },
  power: {
    body: STYLE_TOKENS.palette['steel-slate'].hex,
    accent: STYLE_TOKENS.palette['safety-amber'].hex,
  },
  solar: {
    body: STYLE_TOKENS.palette['steel-dark'].hex,
    accent: STYLE_TOKENS.palette['solar-blue'].hex,
  },
  storage: {
    body: STYLE_TOKENS.palette['concrete-mid'].hex,
    accent: STYLE_TOKENS.palette['wood-crate'].hex,
  },
  workshop: {
    body: STYLE_TOKENS.palette['concrete-light'].hex,
    accent: STYLE_TOKENS.palette['safety-amber'].hex,
  },
  residential: {
    body: STYLE_TOKENS.palette['concrete-light'].hex,
    accent: STYLE_TOKENS.palette['accent-teal'].hex,
  },
  comms: {
    body: STYLE_TOKENS.palette['steel-slate'].hex,
    accent: STYLE_TOKENS.palette['safety-amber'].hex,
  },
  construction: {
    body: STYLE_TOKENS.palette['concrete-mid'].hex,
    accent: STYLE_TOKENS.palette['wood-crate'].hex,
  },
  ruin: {
    body: STYLE_TOKENS.palette['ruin-concrete'].hex,
    accent: STYLE_TOKENS.palette['accent-rust'].hex,
  },
};

function GrayboxBuilding({ spec }: { spec: GrayboxBuildingSpec }) {
  const baseY = useMemo(() => {
    const hw = spec.width * 0.5;
    const hd = spec.depth * 0.5;
    const hCenter = sampleWorldHeight(spec.x, spec.z);
    const hMax = Math.max(
      hCenter,
      sampleWorldHeight(spec.x - hw, spec.z - hd),
      sampleWorldHeight(spec.x + hw, spec.z - hd),
      sampleWorldHeight(spec.x - hw, spec.z + hd),
      sampleWorldHeight(spec.x + hw, spec.z + hd),
    );
    return hMax;
  }, [spec]);

  const colors = CATEGORY_COLORS[spec.category];
  const padH = 0.65; // Foundation plinth embeds cleanly on subtle grade changes
  const bodyW = spec.width - 1.0;
  const bodyD = spec.depth - 1.0;

  return (
    <group position={[spec.x, baseY, spec.z]} rotation={[0, spec.rotY ?? 0, 0]} name={spec.id}>
      {/* Grounded concrete tile foundation pad (exact RTS footprint!) */}
      <mesh position={[0, -padH * 0.3, 0]} castShadow receiveShadow>
        <boxGeometry args={[spec.width, padH, spec.depth]} />
        <meshStandardMaterial color={STYLE_TOKENS.palette['concrete-mid'].hex} roughness={0.88} />
      </mesh>

      {/* Main provisional massing volume */}
      <mesh position={[0, spec.height * 0.5 + 0.15, 0]} castShadow receiveShadow>
        <boxGeometry args={[bodyW, spec.height, bodyD]} />
        <meshStandardMaterial
          color={colors.body}
          roughness={0.82}
          transparent
          opacity={0.86}
        />
      </mesh>

      {/* Rooftop category accent band (for instant RTS silhouette & district readability!) */}
      <mesh position={[0, spec.height + 0.35, 0]} castShadow>
        <boxGeometry args={[bodyW * 0.86, 0.45, bodyD * 0.86]} />
        <meshStandardMaterial color={colors.accent} roughness={0.62} />
      </mesh>

      {/* Subtle rooftop landmark cue for Hero Hub (cyan beacon) or Comms Relay (tall mast) */}
      {spec.category === 'hero-hub' && (
        <mesh position={[0, spec.height + 1.8, 0]} castShadow>
          <boxGeometry args={[3.4, 2.6, 3.4]} />
          <meshStandardMaterial
            color={STYLE_TOKENS.palette['tech-cyan'].hex}
            emissive={STYLE_TOKENS.palette['tech-cyan'].hex}
            emissiveIntensity={0.65}
            roughness={0.4}
          />
        </mesh>
      )}
      {spec.category === 'comms' && (
        <mesh position={[0, spec.height + 3.2, 0]} castShadow>
          <cylinderGeometry args={[0.25, 0.55, 6.2, 8]} />
          <meshStandardMaterial color={STYLE_TOKENS.palette['steel-dark'].hex} roughness={0.7} />
        </mesh>
      )}

      {/* Tactical green footprint outline frame confirming 4m tile spacing */}
      <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <ringGeometry
          args={[
            Math.hypot(spec.width, spec.depth) * 0.49,
            Math.hypot(spec.width, spec.depth) * 0.51,
            4,
          ]}
        />
        <meshBasicMaterial
          color={STYLE_TOKENS.palette['selection-green'].hex}
          transparent
          opacity={0.45}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
}

/**
 * Toggleable Developed-Settlement Graybox Overlay (Scale & Layout Validation ONLY —
 * NOT final buildings!). Shows realistic provisional Phase 2/3/4 building footprints across
 * Central Valley, Residential District, Industrial Basin, Northern Plateau, and Old City Terrace.
 */
export function GrayboxSettlementOverlay() {
  return (
    <group name="graybox_settlement_validation">
      {GRAYBOX_SETTLEMENT_LAYOUT.map((spec) => (
        <GrayboxBuilding key={spec.id} spec={spec} />
      ))}
    </group>
  );
}
