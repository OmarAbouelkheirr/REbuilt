import React from 'react';
import { AbsoluteFill, Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { AMBER, AMBER_LIGHT, DISPLAY, INK, WHITE } from './theme';

/**
 * Outline title that flies at the camera; the next shot is seen through the letters, then fills the frame.
 * Put it over the end of the outgoing shot; `next` is the incoming shot.
 */
export const ZoomThrough: React.FC<{ text: string; next: React.ReactNode; size?: number; id: string }> = ({
  text,
  next,
  size = 260,
  id,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames, width, height } = useVideoConfig();
  const k = frame / durationInFrames;
  // Holds, then accelerates through the camera.
  const scale = interpolate(k, [0, 0.35, 1], [0.85, 1.25, 38], {
    easing: Easing.bezier(0.7, 0, 0.9, 0.6),
    extrapolateRight: 'clamp',
  });
  const strokeO = interpolate(k, [0, 0.12, 0.6, 0.8], [0, 1, 1, 0], { extrapolateRight: 'clamp' });
  const cid = `zt-${id}`;
  const cx = width / 2;
  const cy = height / 2 + size * 0.35;
  return (
    <AbsoluteFill>
      <svg width={width} height={height} style={{ position: 'absolute' }}>
        <defs>
          <clipPath id={cid} clipPathUnits="userSpaceOnUse">
            <text
              x={cx}
              y={cy}
              textAnchor="middle"
              fontFamily={DISPLAY}
              fontWeight={700}
              fontSize={size}
              letterSpacing={6}
              transform={`translate(${cx} ${height / 2}) scale(${scale}) translate(${-cx} ${-height / 2})`}
            >
              {text}
            </text>
          </clipPath>
        </defs>
      </svg>
      <AbsoluteFill style={{ clipPath: `url(#${cid})` }}>{next}</AbsoluteFill>
      {/* Once the letters are huge, fill in the gaps (counters of O, D…) so the cut lands clean. */}
      <AbsoluteFill style={{ opacity: interpolate(k, [0.68, 0.92], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }) }}>
        {next}
      </AbsoluteFill>
      <AbsoluteFill style={{ opacity: strokeO }}>
        <svg width={width} height={height}>
          <text
            x={cx}
            y={cy}
            textAnchor="middle"
            fontFamily={DISPLAY}
            fontWeight={700}
            fontSize={size}
            letterSpacing={6}
            fill="none"
            stroke={AMBER}
            strokeWidth={6 / Math.max(1, scale * 0.6)}
            transform={`translate(${cx} ${height / 2}) scale(${scale}) translate(${-cx} ${-height / 2})`}
            style={{ filter: `drop-shadow(0 0 18px ${AMBER})` }}
          >
            {text}
          </text>
        </svg>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** Two shots side by side, split by a glowing diagonal, with a round badge in the middle. */
export const Split: React.FC<{
  left: React.ReactNode;
  right: React.ReactNode;
  badge: string;
  leftLabel?: string;
  rightLabel?: string;
  /** How far each shot slides inside its half (%), to frame the interesting part. */
  leftShift?: number;
  rightShift?: number;
}> = ({ left, right, badge, leftLabel, rightLabel, leftShift = -22, rightShift = 22 }) => {
  const frame = useCurrentFrame();
  const { fps, width, height } = useVideoConfig();
  const inL = spring({ frame, fps, config: { damping: 18, stiffness: 220 } });
  const inR = spring({ frame: frame - 2, fps, config: { damping: 18, stiffness: 220 } });
  const badgeSp = spring({ frame: frame - 10, fps, config: { damping: 8, stiffness: 200 } });
  const tilt = 7; // % offset of the diagonal
  const label = (txt: string, side: 'l' | 'r', sp: number) => (
    <div
      style={{
        position: 'absolute',
        top: 70,
        [side === 'l' ? 'left' : 'right']: 90,
        padding: '8px 24px',
        borderRadius: 999,
        background: side === 'l' ? `color-mix(in srgb, ${INK} 80%, transparent)` : AMBER,
        color: side === 'l' ? WHITE : INK,
        fontFamily: DISPLAY,
        fontWeight: 700,
        fontSize: 34,
        letterSpacing: 2,
        border: `3px solid ${AMBER}`,
        opacity: sp,
        transform: `translateY(${(1 - sp) * -30}px)`,
      }}
    >
      {txt}
    </div>
  );
  return (
    <AbsoluteFill style={{ background: INK }}>
      <AbsoluteFill
        style={{
          clipPath: `polygon(0 0, ${50 + tilt}% 0, ${50 - tilt}% 100%, 0 100%)`,
          transform: `translateX(${(1 - inL) * -width * 0.5}px)`,
        }}
      >
        <AbsoluteFill style={{ transform: `translateX(${leftShift}%)` }}>{left}</AbsoluteFill>
      </AbsoluteFill>
      <AbsoluteFill
        style={{
          clipPath: `polygon(${50 + tilt}% 0, 100% 0, 100% 100%, ${50 - tilt}% 100%)`,
          transform: `translateX(${(1 - inR) * width * 0.5}px)`,
        }}
      >
        <AbsoluteFill style={{ transform: `translateX(${rightShift}%)` }}>{right}</AbsoluteFill>
      </AbsoluteFill>
      <svg width={width} height={height} style={{ position: 'absolute' }}>
        <line
          x1={width * (0.5 + tilt / 100)}
          y1={0}
          x2={width * (0.5 - tilt / 100)}
          y2={height}
          stroke={AMBER_LIGHT}
          strokeWidth={6}
          opacity={Math.min(inL, inR)}
          style={{ filter: `drop-shadow(0 0 14px ${AMBER}) drop-shadow(0 0 30px ${AMBER})` }}
        />
      </svg>
      {leftLabel && label(leftLabel, 'l', inL)}
      {rightLabel && label(rightLabel, 'r', inR)}
      <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center' }}>
        <div
          style={{
            width: 150,
            height: 150,
            borderRadius: 999,
            background: `radial-gradient(circle at 35% 30%, ${AMBER_LIGHT}, ${AMBER})`,
            border: `6px solid ${WHITE}`,
            boxShadow: `0 0 0 8px color-mix(in srgb, ${AMBER} 40%, transparent), 0 10px 0 ${INK}`,
            display: 'grid',
            placeItems: 'center',
            fontFamily: DISPLAY,
            fontWeight: 700,
            fontSize: 64,
            color: INK,
            transform: `scale(${badgeSp}) rotate(${(1 - badgeSp) * -90}deg)`,
          }}
        >
          {badge}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/**
 * Before → after: a glowing line sweeps across the frame and the "after" shot is revealed behind it.
 * Both shots should be framed alike (same camera) so the change reads instantly.
 */
export const Wipe: React.FC<{ before: React.ReactNode; after: React.ReactNode; at: number; frames?: number }> = ({
  before,
  after,
  at,
  frames = 12,
}) => {
  const frame = useCurrentFrame();
  const { height } = useVideoConfig();
  const k = interpolate(frame, [at, at + frames], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.65, 0, 0.35, 1),
  });
  const x = k * 100;
  return (
    <AbsoluteFill>
      <AbsoluteFill>{before}</AbsoluteFill>
      <AbsoluteFill style={{ clipPath: `inset(0 ${100 - x}% 0 0)` }}>{after}</AbsoluteFill>
      {k > 0 && k < 1 && (
        <div
          style={{
            position: 'absolute',
            top: 0,
            left: `calc(${x}% - 4px)`,
            width: 8,
            height,
            background: WHITE,
            boxShadow: `0 0 24px 8px ${AMBER}, 0 0 80px 24px color-mix(in srgb, ${AMBER} 60%, transparent)`,
          }}
        />
      )}
    </AbsoluteFill>
  );
};

/** One hard-hitting flash-forward cut: punch-in zoom + exposure spike on the first frames. */
export const PunchIn: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const frame = useCurrentFrame();
  const scale = interpolate(frame, [0, 5], [1.18, 1], { extrapolateRight: 'clamp', easing: Easing.out(Easing.cubic) });
  const bright = interpolate(frame, [0, 3], [2.2, 1], { extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill style={{ transform: `scale(${scale})`, filter: `brightness(${bright})` }}>{children}</AbsoluteFill>
  );
};
