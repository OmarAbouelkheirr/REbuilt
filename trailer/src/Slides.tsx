import React from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { Clip, type Cam } from './Clip';
import { AMBER, AMBER_DEEP, AMBER_LIGHT, BODY, DISPLAY, INK, WHITE } from './theme';

const ease = (frame: number, delay: number, fps: number) =>
  spring({ frame: frame - delay, fps, config: { damping: 16, stiffness: 140 } });

const panel: React.CSSProperties = {
  background: `color-mix(in srgb, ${INK} 86%, transparent)`,
  border: `3px solid ${AMBER}`,
  borderRadius: 26,
  boxShadow: `0 10px 0 color-mix(in srgb, ${INK} 90%, black)`,
};

/** Blurred, darkened footage behind text slides. */
export const Backdrop: React.FC<{ src: string; from: number; cam?: Cam }> = ({ src, from, cam }) => (
  <AbsoluteFill>
    <Clip src={src} from={from} camFrom={cam ?? { x: 0.5, y: 0.5, zoom: 1.15 }} camTo={{ x: 0.5, y: 0.5, zoom: 1.05 }} blurFrom={10} blurTo={12} />
    <AbsoluteFill style={{ background: `color-mix(in srgb, ${INK} 62%, transparent)` }} />
  </AbsoluteFill>
);

/** Concept card: game footage on the left, the idea and where it lives in real life on the right. */
export const ConceptCard: React.FC<{
  concept: string;
  game: string;
  life: string;
  src: string;
  from: number;
  cam?: Cam;
  speed?: number;
  index?: string;
}> = ({ concept, game, life, src, from, cam, speed, index }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const a = ease(frame, 0, fps);
  const b = ease(frame, 5, fps);
  const c = ease(frame, 10, fps);
  const out = interpolate(frame, [durationInFrames - 6, durationInFrames], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill style={{ background: INK, opacity: 1 - out * 0.6 }}>
      <AbsoluteFill style={{ background: `radial-gradient(ellipse at 30% 40%, color-mix(in srgb, ${AMBER} 22%, ${INK}), ${INK} 70%)` }} />
      <div
        style={{
          position: 'absolute',
          left: 90,
          top: 150,
          width: 1000,
          height: 760,
          overflow: 'hidden',
          ...panel,
          transform: `translateX(${(1 - a) * -260}px) rotate(${(1 - a) * -3}deg)`,
          opacity: a,
        }}
      >
        <Clip src={src} from={from} speed={speed} camFrom={cam ?? { x: 0.5, y: 0.5, zoom: 1.3 }} camTo={{ ...(cam ?? { x: 0.5, y: 0.5, zoom: 1.3 }), zoom: (cam?.zoom ?? 1.3) + 0.12 }} grade="none" />
      </div>
      <div style={{ position: 'absolute', left: 1160, top: 170, width: 680, color: WHITE, fontFamily: DISPLAY }}>
        {index && (
          <div style={{ fontSize: 30, letterSpacing: 4, color: AMBER_LIGHT, opacity: a, fontWeight: 700 }}>{index}</div>
        )}
        <div
          style={{
            fontSize: 104,
            fontWeight: 700,
            lineHeight: 1,
            textTransform: 'uppercase',
            background: `linear-gradient(180deg, ${AMBER_LIGHT}, ${AMBER} 50%, ${AMBER_DEEP})`,
            WebkitBackgroundClip: 'text',
            color: 'transparent',
            transform: `scale(${0.7 + 0.3 * a})`,
            transformOrigin: 'left center',
            opacity: a,
            margin: '10px 0 40px',
          }}
        >
          {concept}
        </div>
        <Row label="IN THE GAME" text={game} t={b} />
        <Row label="IN REAL LIFE" text={life} t={c} highlight />
      </div>
    </AbsoluteFill>
  );
};

const Row: React.FC<{ label: string; text: string; t: number; highlight?: boolean }> = ({ label, text, t, highlight }) => (
  <div
    style={{
      ...panel,
      border: `3px solid ${highlight ? AMBER : 'color-mix(in srgb, #FFF8EC 25%, transparent)'}`,
      padding: '22px 28px',
      marginBottom: 26,
      opacity: t,
      transform: `translateY(${(1 - t) * 40}px)`,
      background: highlight ? `color-mix(in srgb, ${AMBER} 18%, ${INK})` : panel.background,
    }}
  >
    <div style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 24, letterSpacing: 4, color: highlight ? AMBER_LIGHT : 'color-mix(in srgb, #FFF8EC 70%, transparent)' }}>
      {label}
    </div>
    <div style={{ fontFamily: BODY, fontWeight: 700, fontSize: 40, lineHeight: 1.2, marginTop: 6, color: WHITE }}>{text}</div>
  </div>
);

/** Section opener: chapter number, title, one-line promise. */
export const SectionTitle: React.FC<{ n: string; title: string; sub?: string }> = ({ n, title, sub }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const a = ease(frame, 0, fps);
  const b = ease(frame, 8, fps);
  return (
    <AbsoluteFill style={{ justifyContent: 'center', alignItems: 'center', textAlign: 'center', color: WHITE }}>
      <div style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 34, letterSpacing: 8, color: AMBER_LIGHT, opacity: a }}>{n}</div>
      <div
        style={{
          fontFamily: DISPLAY,
          fontWeight: 700,
          fontSize: 132,
          textTransform: 'uppercase',
          lineHeight: 1.05,
          background: `linear-gradient(180deg, ${AMBER_LIGHT}, ${AMBER} 50%, ${AMBER_DEEP})`,
          WebkitBackgroundClip: 'text',
          color: 'transparent',
          transform: `scale(${1.3 - 0.3 * a})`,
          opacity: a,
          filter: `blur(${(1 - a) * 10}px) drop-shadow(0 6px 0 ${INK})`,
        }}
      >
        {title}
      </div>
      {sub && (
        <div style={{ fontFamily: BODY, fontWeight: 700, fontSize: 40, marginTop: 18, maxWidth: 1300, opacity: b, transform: `translateY(${(1 - b) * 20}px)` }}>
          {sub}
        </div>
      )}
    </AbsoluteFill>
  );
};

/** Lower-third narration caption over gameplay (the video has no voice-over, so the text carries it). */
export const Caption: React.FC<{ kicker?: string; text: string }> = ({ kicker, text }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();
  const a = ease(frame, 4, fps);
  const out = interpolate(frame, [durationInFrames - 8, durationInFrames], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return (
    <AbsoluteFill style={{ justifyContent: 'flex-end', alignItems: 'flex-start', padding: '0 0 70px 90px' }}>
      <div
        style={{
          ...panel,
          maxWidth: 1180,
          padding: '20px 30px 24px',
          opacity: a * (1 - out),
          transform: `translateX(${(1 - a) * -60}px)`,
        }}
      >
        {kicker && <div style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 26, letterSpacing: 4, color: AMBER_LIGHT }}>{kicker}</div>}
        <div style={{ fontFamily: BODY, fontWeight: 700, fontSize: 40, lineHeight: 1.25, color: WHITE, marginTop: kicker ? 6 : 0 }}>{text}</div>
      </div>
    </AbsoluteFill>
  );
};

/** Bullet slide: heading + items that pop in one by one. */
export const Bullets: React.FC<{ heading: string; items: Array<{ title: string; text: string }>; cols?: number }> = ({ heading, items, cols = 2 }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const h = ease(frame, 0, fps);
  return (
    <AbsoluteFill style={{ padding: '90px 110px', color: WHITE, justifyContent: 'center' }}>
      <div style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 76, color: AMBER, opacity: h, transform: `translateY(${(1 - h) * -20}px)`, marginBottom: 40 }}>
        {heading}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${cols}, 1fr)`, gap: 28 }}>
        {items.map((it, i) => {
          const t = ease(frame, 10 + i * 9, fps);
          return (
            <div key={i} style={{ ...panel, padding: '26px 30px', opacity: t, transform: `translateY(${(1 - t) * 40}px) scale(${0.95 + 0.05 * t})` }}>
              <div style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 40, color: AMBER_LIGHT }}>{it.title}</div>
              <div style={{ fontFamily: BODY, fontWeight: 600, fontSize: 31, lineHeight: 1.3, marginTop: 8 }}>{it.text}</div>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

/** HUB architecture: boxes appear left to right with animated arrows. */
export const Architecture: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const box = (x: number, y: number, w: number, h: number, title: string, lines: string[], d: number) => {
    const t = ease(frame, d, fps);
    return (
      <div style={{ position: 'absolute', left: x, top: y, width: w, height: h, ...panel, padding: '20px 24px', opacity: t, transform: `scale(${0.85 + 0.15 * t})` }}>
        <div style={{ fontFamily: DISPLAY, fontWeight: 700, fontSize: 36, color: AMBER_LIGHT }}>{title}</div>
        {lines.map((l, i) => (
          <div key={i} style={{ fontFamily: BODY, fontWeight: 600, fontSize: 25, color: WHITE, marginTop: 6 }}>
            {l}
          </div>
        ))}
      </div>
    );
  };
  const arrow = (x1: number, x2: number, y: number, d: number, label: string) => {
    const t = interpolate(frame - d, [0, 12], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
    return (
      <g opacity={t}>
        <line x1={x1} y1={y} x2={x1 + (x2 - x1) * t} y2={y} stroke={AMBER} strokeWidth={6} strokeLinecap="round" />
        <polygon points={`${x2},${y} ${x2 - 22},${y - 13} ${x2 - 22},${y + 13}`} fill={AMBER} opacity={t > 0.95 ? 1 : 0} />
        <text x={(x1 + x2) / 2} y={y - 18} textAnchor="middle" fill={WHITE} fontFamily={DISPLAY} fontWeight={700} fontSize={24}>
          {label}
        </text>
      </g>
    );
  };
  return (
    <AbsoluteFill style={{ color: WHITE }}>
      <div style={{ position: 'absolute', left: 110, top: 80, fontFamily: DISPLAY, fontWeight: 700, fontSize: 70, color: AMBER }}>HUB · how the AI tutor works</div>
      <svg width={1920} height={1080} style={{ position: 'absolute' }}>
        {arrow(530, 700, 420, 20, 'WebSocket')}
        {arrow(1170, 1340, 420, 34, 'LiteLLM')}
      </svg>
      {box(110, 250, 420, 380, 'The game', ['Player asks a question', 'Streams the reply', 'Runs HUB’s tools:', '· highlight a code line', '· move the camera', '· open a library page'], 6)}
      {box(700, 250, 470, 380, 'Agent server', ['Python · FastAPI', 'LangGraph agent loop', '12 game tools (read + point)', 'ReplyGuard checks every reply', 'Code guard: no full answers'], 20)}
      {box(1340, 250, 460, 380, 'Language model', ['Any provider via LiteLLM', 'Fallback model on rate limits', 'Swappable per deployment', 'Fake model for tests'], 34)}
      {box(700, 680, 470, 230, 'Memory', ['SQLite + summarizer', 'Remembers each player', 'between sessions'], 48)}
      {box(110, 680, 420, 230, 'Reads the real state', ['objective · code · diagnostics', 'runtime trace · world'], 56)}
      {box(1340, 680, 460, 230, 'Fits each player', ['Tone set by age & experience', 'Arabic (RTL) or English'], 64)}
    </AbsoluteFill>
  );
};
