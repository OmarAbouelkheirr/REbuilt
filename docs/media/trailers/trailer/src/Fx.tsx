import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame, useVideoConfig } from 'remotion';
import { AMBER, AMBER_LIGHT, DISPLAY, INK, rand, WHITE } from './theme';

/** Full-frame flash that blows out and decays (white or warm amber). */
export const Flash: React.FC<{ color?: 'white' | 'amber'; peakAt?: number }> = ({ color = 'amber', peakAt = 3 }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const o = interpolate(frame, [0, peakAt, durationInFrames], [0, 1, 0], { extrapolateRight: 'clamp' });
  const bg =
    color === 'white'
      ? `radial-gradient(ellipse at 50% 50%, ${WHITE} 0%, ${WHITE} 40%, ${AMBER_LIGHT} 100%)`
      : `radial-gradient(ellipse at 50% 50%, ${WHITE} 0%, ${AMBER_LIGHT} 35%, ${AMBER} 100%)`;
  return <AbsoluteFill style={{ background: bg, opacity: o, mixBlendMode: 'screen' }} />;
};

/** Radial speed lines bursting from the centre. */
export const SpeedLines: React.FC<{ count?: number; color?: string }> = ({ count = 70, color = AMBER }) => {
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const cx = width / 2;
  const cy = height / 2;
  return (
    <AbsoluteFill>
      <svg width={width} height={height}>
        {Array.from({ length: count }, (_, i) => {
          const a = rand(i) * Math.PI * 2;
          const speed = 0.5 + rand(i + 99) * 1.2;
          const cycle = ((frame * speed * 0.05 + rand(i + 7)) % 1 + 1) % 1;
          const r0 = 120 + cycle * 1100;
          const len = 60 + cycle * 380;
          const x1 = cx + Math.cos(a) * r0;
          const y1 = cy + Math.sin(a) * r0;
          const x2 = cx + Math.cos(a) * (r0 + len);
          const y2 = cy + Math.sin(a) * (r0 + len);
          return (
            <line
              key={i}
              x1={x1}
              y1={y1}
              x2={x2}
              y2={y2}
              stroke={color}
              strokeWidth={1 + rand(i + 3) * 3}
              strokeLinecap="round"
              opacity={Math.sin(cycle * Math.PI) * 0.75}
            />
          );
        })}
      </svg>
    </AbsoluteFill>
  );
};

/**
 * Digital glitch over its children: horizontal slices jump sideways and the red/blue channels split.
 * `amount` 0..1 can be animated by the caller.
 */
export const Glitch: React.FC<{ children: React.ReactNode; amount: number; seed?: number }> = ({ children, amount, seed = 1 }) => {
  const frame = useCurrentFrame();
  if (amount <= 0.01) return <>{children}</>;
  const slices = 7;
  const off = amount * 28;
  return (
    <AbsoluteFill>
      {/* channel split */}
      <AbsoluteFill style={{ transform: `translateX(${-off}px)`, filter: 'url(#keepRed)', mixBlendMode: 'screen' }}>{children}</AbsoluteFill>
      <AbsoluteFill style={{ transform: `translateX(${off}px)`, filter: 'url(#keepBlue)', mixBlendMode: 'screen' }}>{children}</AbsoluteFill>
      <AbsoluteFill style={{ filter: 'url(#keepGreen)', mixBlendMode: 'screen' }}>{children}</AbsoluteFill>
      {/* sliced displacement */}
      {Array.from({ length: slices }, (_, i) => {
        const r = rand(seed * 31 + i * 7 + Math.floor(frame / 2) * 13);
        if (r > 0.45 * amount + 0.1) return null;
        const top = rand(i * 17 + frame) * 100;
        const h = 2 + rand(i * 5 + frame) * 9;
        const dx = (rand(i + frame * 3) - 0.5) * 260 * amount;
        return (
          <AbsoluteFill
            key={i}
            style={{ clipPath: `inset(${top}% 0 ${Math.max(0, 100 - top - h)}% 0)`, transform: `translateX(${dx}px)` }}
          >
            {children}
          </AbsoluteFill>
        );
      })}
      <svg width="0" height="0" style={{ position: 'absolute' }}>
        <filter id="keepRed">
          <feColorMatrix type="matrix" values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" />
        </filter>
        <filter id="keepGreen">
          <feColorMatrix type="matrix" values="0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" />
        </filter>
        <filter id="keepBlue">
          <feColorMatrix type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" />
        </filter>
      </svg>
    </AbsoluteFill>
  );
};

/** Cinematic finishing layer: vignette, soft film grain, faint scanline. Always on top. */
export const Finish: React.FC = () => {
  const frame = useCurrentFrame();
  const seed = frame % 8;
  return (
    <AbsoluteFill style={{ pointerEvents: 'none' }}>
      <AbsoluteFill
        style={{
          background: `radial-gradient(ellipse at 50% 50%, transparent 52%, color-mix(in srgb, ${INK} 72%, transparent) 100%)`,
        }}
      />
      <AbsoluteFill style={{ opacity: 0.09, mixBlendMode: 'overlay' }}>
        <svg width="100%" height="100%">
          <filter id={`grain${seed}`}>
            <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed={seed} />
          </filter>
          <rect width="100%" height="100%" filter={`url(#grain${seed})`} />
        </svg>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** Warm light leak drifting across the frame (screen blend). */
export const LightLeak: React.FC<{ from?: number; to?: number }> = ({ from = -0.3, to = 1.3 }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const k = frame / durationInFrames;
  const x = (from + (to - from) * k) * 100;
  const o = Math.sin(Math.min(1, k) * Math.PI);
  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(ellipse 45% 80% at ${x}% 40%, ${AMBER_LIGHT} 0%, color-mix(in srgb, ${AMBER} 60%, transparent) 30%, transparent 70%)`,
        mixBlendMode: 'screen',
        opacity: o * 0.8,
      }}
    />
  );
};

/** Letterbox bars that slide in. */
export const Letterbox: React.FC<{ size?: number }> = ({ size = 92 }) => {
  const frame = useCurrentFrame();
  const t = interpolate(frame, [0, 10], [0, 1], { extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill>
      <div style={{ position: 'absolute', left: 0, right: 0, top: 0, height: size * t, background: 'black' }} />
      <div style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: size * t, background: 'black' }} />
    </AbsoluteFill>
  );
};

/** Rolling number counter with label, for economy shots. */
export const Counter: React.FC<{ to: number; label: string; suffix?: string; x: number; y: number; delay?: number }> = ({
  to,
  label,
  suffix = '',
  x,
  y,
  delay = 0,
}) => {
  const frame = useCurrentFrame();
  const t = interpolate(frame - delay, [0, 26], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  const eased = 1 - Math.pow(1 - t, 3);
  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        opacity: Math.min(1, t * 3),
        transform: `translateY(${(1 - t) * 20}px)`,
        fontFamily: DISPLAY,
        fontWeight: 700,
        color: WHITE,
        filter: `drop-shadow(0 4px 0 ${INK})`,
      }}
    >
      <div style={{ fontSize: 86, color: AMBER, lineHeight: 1 }}>
        +{Math.round(to * eased)}
        {suffix}
      </div>
      <div style={{ fontSize: 28, letterSpacing: 2 }}>{label}</div>
    </div>
  );
};

/** Camera shake wrapper (decaying), for impacts. */
export const Shake: React.FC<{ children: React.ReactNode; at?: number; strength?: number }> = ({ children, at = 0, strength = 14 }) => {
  const frame = useCurrentFrame();
  const f = frame - at;
  const amp = f >= 0 && f < 10 ? (1 - f / 10) * strength : 0;
  const dx = (rand(frame * 3.1) - 0.5) * 2 * amp;
  const dy = (rand(frame * 7.7) - 0.5) * 2 * amp;
  return <AbsoluteFill style={{ transform: `translate(${dx}px, ${dy}px) scale(${1 + amp / 400})` }}>{children}</AbsoluteFill>;
};
