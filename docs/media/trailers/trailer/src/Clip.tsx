import React from 'react';
import { AbsoluteFill, Easing, interpolate, OffthreadVideo, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { FPS } from './theme';

/** A virtual camera move over recorded footage: where we look (0..1 of the frame) and how close. */
export type Cam = { x: number; y: number; zoom: number; rot?: number };

export type ClipProps = {
  src: string;
  /** Seconds into the source file where this shot starts. */
  from: number;
  /** Source playback speed (2 = time-lapse). */
  speed?: number;
  camFrom?: Cam;
  camTo?: Cam;
  /** Colour grade. */
  grade?: 'warm' | 'cold' | 'alarm' | 'night' | 'none';
  /** Blur the footage (px), e.g. behind a big title. Can be animated via blurFrom/blurTo. */
  blurFrom?: number;
  blurTo?: number;
  /** Fade/blur in & out over this many frames (soft dissolve edges). */
  softIn?: number;
  softOut?: number;
  /** Horizontal motion-blur whip at the start/end (frames). */
  whipIn?: number;
  whipOut?: number;
  style?: React.CSSProperties;
};

const GRADES: Record<NonNullable<ClipProps['grade']>, string> = {
  warm: 'saturate(1.18) contrast(1.08) brightness(1.02) sepia(0.12)',
  cold: 'saturate(0.85) contrast(1.12) brightness(0.92) hue-rotate(-8deg)',
  alarm: 'saturate(1.3) contrast(1.15) brightness(0.9) sepia(0.35) hue-rotate(-18deg)',
  night: 'saturate(1.1) contrast(1.2) brightness(0.95)',
  none: '',
};

export const Clip: React.FC<ClipProps> = ({
  src,
  from,
  speed = 1,
  camFrom = { x: 0.5, y: 0.5, zoom: 1 },
  camTo,
  grade = 'warm',
  blurFrom = 0,
  blurTo,
  softIn = 0,
  softOut = 0,
  whipIn = 0,
  whipOut = 0,
  style,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames, width, height } = useVideoConfig();
  const end = camTo ?? camFrom;
  const k = interpolate(frame, [0, durationInFrames], [0, 1], {
    extrapolateRight: 'clamp',
    easing: Easing.bezier(0.33, 0, 0.2, 1),
  });
  const zoom = camFrom.zoom + (end.zoom - camFrom.zoom) * k;
  const cx = camFrom.x + (end.x - camFrom.x) * k;
  const cy = camFrom.y + (end.y - camFrom.y) * k;
  const rot = (camFrom.rot ?? 0) + ((end.rot ?? 0) - (camFrom.rot ?? 0)) * k;
  // Keep the zoomed frame covering the screen.
  const maxX = (1 - 1 / zoom) / 2;
  const tx = -Math.max(-maxX, Math.min(maxX, cx - 0.5)) * width * zoom;
  const ty = -Math.max(-maxX, Math.min(maxX, cy - 0.5)) * height * zoom;

  let blur = blurFrom + ((blurTo ?? blurFrom) - blurFrom) * k;
  let opacity = 1;
  let whipX = 0;
  if (softIn > 0 && frame < softIn) {
    const t = frame / softIn;
    opacity = t;
    blur += (1 - t) * 18;
  }
  if (softOut > 0 && frame > durationInFrames - softOut) {
    const t = (durationInFrames - frame) / softOut;
    opacity = Math.min(opacity, t);
    blur += (1 - t) * 18;
  }
  if (whipIn > 0 && frame < whipIn) {
    const t = 1 - frame / whipIn;
    whipX = t * t * width * 0.35;
  }
  if (whipOut > 0 && frame > durationInFrames - whipOut) {
    const t = 1 - (durationInFrames - frame) / whipOut;
    whipX = -t * t * width * 0.35;
  }

  return (
    <AbsoluteFill style={{ overflow: 'hidden', opacity, ...style }}>
      <AbsoluteFill
        style={{
          transform: `translate(${tx + whipX}px, ${ty}px) scale(${zoom}) rotate(${rot}deg)`,
          filter: `${GRADES[grade]} blur(${blur}px)`,
        }}
      >
        <OffthreadVideo
          src={staticFile(`footage/${src}.mp4`)}
          startFrom={Math.round(from * FPS)}
          playbackRate={speed}
          muted
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
        />
      </AbsoluteFill>
      {Math.abs(whipX) > 2 && (
        // Fake motion blur: a stretched, faded copy trailing the whip.
        <AbsoluteFill style={{ backdropFilter: `blur(${Math.min(40, Math.abs(whipX) / 12)}px)` }} />
      )}
    </AbsoluteFill>
  );
};
