import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { AMBER, AMBER_DEEP, AMBER_LIGHT, DISPLAY, INK, WHITE } from './theme';

export type Line = {
  text: string;
  /** px */
  size: number;
  amber?: boolean;
  /** words: each word blurs/rises in · slam: whole line punches in with an echo · letters: letter-by-letter drop */
  mode?: 'words' | 'slam' | 'letters';
  /** frames after the title starts */
  delay?: number;
  outline?: boolean;
};

type Place = 'center' | 'bottom' | 'bottom-left' | 'top-right' | 'top-left';

const PLACE: Record<Place, React.CSSProperties> = {
  center: { justifyContent: 'center', alignItems: 'center', textAlign: 'center' },
  bottom: { justifyContent: 'flex-end', alignItems: 'center', textAlign: 'center', paddingBottom: 110 },
  'bottom-left': { justifyContent: 'flex-end', alignItems: 'flex-start', textAlign: 'left', padding: '0 0 110px 120px' },
  'top-right': { justifyContent: 'flex-start', alignItems: 'flex-end', textAlign: 'right', padding: '110px 120px 0 0' },
  'top-left': { justifyContent: 'flex-start', alignItems: 'flex-start', textAlign: 'left', padding: '110px 0 0 120px' },
};

const fill = (amber?: boolean, outline?: boolean): React.CSSProperties =>
  outline
    ? { color: 'transparent', WebkitTextStroke: `4px ${AMBER}` }
    : amber
      ? {
          background: `linear-gradient(180deg, ${AMBER_LIGHT} 0%, ${AMBER} 48%, ${AMBER_DEEP} 100%)`,
          WebkitBackgroundClip: 'text',
          backgroundClip: 'text',
          color: 'transparent',
        }
      : { color: WHITE };

const base = (size: number): React.CSSProperties => ({
  fontFamily: DISPLAY,
  fontWeight: 700,
  fontSize: size,
  lineHeight: 1.02,
  letterSpacing: size > 90 ? 2 : 1,
  textTransform: 'uppercase',
  whiteSpace: 'pre',
});

const LineView: React.FC<{ line: Line; frame: number; fps: number }> = ({ line, frame, fps }) => {
  const f = frame - (line.delay ?? 0);
  const mode = line.mode ?? (line.amber ? 'slam' : 'words');
  if (f < 0) return <div style={{ ...base(line.size), opacity: 0 }}>{line.text}</div>;

  if (mode === 'words') {
    const words = line.text.split(' ');
    return (
      <div style={base(line.size)}>
        {words.map((w, i) => {
          const t = interpolate(f - i * 3, [0, 7], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
          return (
            <span
              key={i}
              style={{
                display: 'inline-block',
                opacity: t,
                transform: `translateY(${(1 - t) * 26}px) scale(${1.15 - 0.15 * t})`,
                filter: `blur(${(1 - t) * 14}px)`,
                ...fill(line.amber, line.outline),
              }}
            >
              {w}
              {i < words.length - 1 ? ' ' : ''}
            </span>
          );
        })}
      </div>
    );
  }

  if (mode === 'letters') {
    const chars = [...line.text];
    return (
      <div style={base(line.size)}>
        {chars.map((c, i) => {
          const sp = spring({ frame: f - i * 1.6, fps, config: { damping: 11, stiffness: 190, mass: 0.6 } });
          const t = Math.min(1, sp);
          return (
            <span
              key={i}
              style={{
                display: 'inline-block',
                opacity: Math.min(1, sp * 2),
                transform: `translateY(${(1 - sp) * -70}px) scale(${0.6 + 0.4 * sp})`,
                filter: `blur(${(1 - t) * 16}px)`,
                ...fill(line.amber, line.outline),
              }}
            >
              {c === ' ' ? ' ' : c}
            </span>
          );
        })}
      </div>
    );
  }

  // slam
  const sp = spring({ frame: f, fps, config: { damping: 9, stiffness: 230, mass: 0.7 } });
  const scale = 1.7 - 0.7 * sp;
  const blur = Math.max(0, (1 - sp) * 18);
  const shake = f < 8 ? Math.sin(f * 2.7) * (8 - f) * 1.6 : 0;
  const echoT = interpolate(f, [2, 16], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <div style={{ position: 'relative', transform: `translate(${shake}px, ${shake * 0.4}px)` }}>
      {echoT > 0 && echoT < 1 && (
        <div
          style={{
            ...base(line.size),
            position: 'absolute',
            inset: 0,
            color: 'transparent',
            WebkitTextStroke: `2px ${AMBER}`,
            opacity: 0.55 * (1 - echoT),
            transform: `scale(${1 + echoT * 0.35})`,
          }}
        >
          {line.text}
        </div>
      )}
      <div
        style={{
          ...base(line.size),
          ...fill(line.amber, line.outline),
          opacity: Math.min(1, sp * 1.6),
          transform: `scale(${scale})`,
          filter: `blur(${blur}px)`,
        }}
      >
        {line.text}
      </div>
    </div>
  );
};

export const Title: React.FC<{ lines: Line[]; place?: Place; outFrames?: number; dim?: boolean }> = ({
  lines,
  place = 'center',
  outFrames = 7,
  dim = true,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const out = interpolate(frame, [durationInFrames - outFrames, durationInFrames], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  return (
    <AbsoluteFill style={{ flexDirection: 'column', ...PLACE[place] }}>
      {dim && (
        <AbsoluteFill
          style={{
            background:
              place === 'center'
                ? `radial-gradient(ellipse at 50% 50%, color-mix(in srgb, ${INK} 55%, transparent) 0%, transparent 62%)`
                : `linear-gradient(0deg, color-mix(in srgb, ${INK} 70%, transparent) 0%, transparent 42%)`,
            opacity: 1 - out,
          }}
        />
      )}
      <div
        style={{
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'inherit',
          gap: 4,
          opacity: 1 - out,
          transform: `scale(${1 + out * 0.12})`,
          filter: `blur(${out * 14}px) drop-shadow(0 6px 0 color-mix(in srgb, ${INK} 85%, transparent)) drop-shadow(0 0 28px color-mix(in srgb, ${INK} 70%, transparent))`,
        }}
      >
        {lines.map((l, i) => (
          <LineView key={i} line={l} frame={frame} fps={fps} />
        ))}
      </div>
    </AbsoluteFill>
  );
};

/** Small round-icon label pill (e.g. "⏱ TIME-LAPSE ×3"). */
export const Pill: React.FC<{ icon: string; label: string; place?: Place; delay?: number }> = ({
  icon,
  label,
  place = 'top-left',
  delay = 0,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const sp = spring({ frame: frame - delay, fps, config: { damping: 13, stiffness: 160 } });
  return (
    <AbsoluteFill style={{ flexDirection: 'column', ...PLACE[place] }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 14,
          padding: '10px 26px 10px 10px',
          borderRadius: 999,
          background: `color-mix(in srgb, ${INK} 82%, transparent)`,
          border: `3px solid ${AMBER}`,
          color: WHITE,
          fontFamily: DISPLAY,
          fontWeight: 700,
          fontSize: 34,
          letterSpacing: 1.5,
          transform: `scale(${sp}) translateX(${(1 - sp) * -40}px)`,
          opacity: sp,
        }}
      >
        <span
          style={{
            width: 52,
            height: 52,
            borderRadius: 999,
            background: AMBER,
            color: INK,
            display: 'grid',
            placeItems: 'center',
            fontSize: 30,
          }}
        >
          {icon}
        </span>
        {label}
      </div>
    </AbsoluteFill>
  );
};
