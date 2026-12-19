import React from 'react';
import { AbsoluteFill, interpolate, Sequence, useCurrentFrame, useVideoConfig } from 'remotion';
import { Clip } from './Clip';
import { Finish, SpeedLines } from './Fx';
import { Architecture, Backdrop, Bullets, Caption, ConceptCard, SectionTitle } from './Slides';
import { AMBER, INK, s } from './theme';
import { Title } from './Title';
import { Trailer, TRAILER_SECONDS } from './Trailer';
import { Wipe } from './Transitions';

/** Short fade in and out around each segment so cuts between sections breathe. */
const Fade: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const f = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const o = interpolate(f, [0, 8, durationInFrames - 8, durationInFrames], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' });
  return <AbsoluteFill style={{ opacity: o }}>{children}</AbsoluteFill>;
};

const CODE = { x: 0.78, y: 0.45, zoom: 1.45 };

type Seg = { len: number; name: string; node: React.ReactNode; raw?: boolean };

/** One gameplay beat: footage plus a narration caption. */
const beat = (name: string, len: number, src: string, from: number, kicker: string, text: string, opts: { cam?: { x: number; y: number; zoom: number }; speed?: number } = {}): Seg => ({
  name,
  len,
  node: (
    <>
      <Clip src={src} from={from} speed={opts.speed} camFrom={opts.cam ?? { x: 0.5, y: 0.5, zoom: 1.08 }} camTo={{ ...(opts.cam ?? { x: 0.5, y: 0.5, zoom: 1.08 }), zoom: (opts.cam?.zoom ?? 1.08) + 0.06 }} grade="none" />
      <Caption kicker={kicker} text={text} />
    </>
  ),
});

const section = (name: string, len: number, n: string, title: string, sub: string, src: string, from: number): Seg => ({
  name,
  len,
  node: (
    <>
      <Backdrop src={src} from={from} />
      <SectionTitle n={n} title={title} sub={sub} />
    </>
  ),
});

const concept = (len: number, i: number, c: { concept: string; game: string; life: string; src: string; from: number; cam?: { x: number; y: number; zoom: number }; speed?: number }): Seg => ({
  name: `concept ${c.concept}`,
  len,
  node: <ConceptCard index={`CONCEPT ${i}`} {...c} />,
});

const SEGMENTS: Seg[] = [
  { name: 'trailer', len: TRAILER_SECONDS, node: <Trailer />, raw: true },

  // ── 1. Vision ──
  {
    name: 'vision',
    len: 7,
    node: (
      <>
        <Backdrop src="camp_big" from={2} />
        <SectionTitle
          n="OUR VISION"
          title="Learn to code by rebuilding a world"
          sub="Programming is not a list of tools. It is a way of thinking — so we teach it inside a world that needs it."
        />
      </>
    ),
  },

  // ── 2. Core loop: problem → code → the camp changes ──
  section('loop head', 3, '01', 'Gameplay', 'Find a problem. Write code. Watch the camp change.', 'carts_auto', 2),
  beat('brief', 5, 'g_brief', 2, 'A REAL PROBLEM', 'Every mission is a problem in the camp — not an exercise.', { cam: { x: 0.5, y: 0.5, zoom: 1.25 } }),
  beat('cards', 5, 'cards', 2, 'STEP 1 · CODE BLOCKS', 'Beginners snap instruction cards together. No syntax errors.', { cam: CODE }),
  beat('text', 4, 'code_t1', 0.8, 'STEP 2 · TEXT CODE', 'The same program as real text. The cards were code all along.', { cam: CODE }),
  beat('run', 10, 'g_run', 4, 'STEP 3 · RUN & DEBUG', 'Run it in the world, then step line by line: the highlighted line is what the cart does right now.', { cam: { x: 0.7, y: 0.5, zoom: 1.25 }, speed: 1.2 }),
  beat('auto', 5, 'carts_auto', 1, 'THE WORLD RUNS YOUR CODE', 'Fix the program and the whole supply chain fixes itself.', { cam: { x: 0.5, y: 0.5, zoom: 1.15 }, speed: 1.5 }),
  beat('buildings', 5, 'building_type', 1.5, 'BUILDINGS ARE PROGRAMMABLE', 'The workshop decides what to craft and where to send it.', { cam: { x: 0.75, y: 0.45, zoom: 1.35 }, speed: 1.2 }),
  beat('docs', 6, 'docs_diagram', 1.5, 'KNOWLEDGE LIBRARY', 'Every concept has a page with an illustrated step-by-step in the valley.', { cam: { x: 0.5, y: 0.45, zoom: 1.3 } }),

  // ── 3. AI ──
  section('ai head', 3, '02', 'HUB · the AI agent', 'It sees your game and coaches you — it never hands you the answer.', 'hub_en', 8),
  beat('hub en', 10, 'hub_en', 3.2, 'ASK ANYTHING', 'HUB reads the real game state — your code, its errors, the world — and explains what went wrong.', { cam: { x: 0.8, y: 0.4, zoom: 1.6 } }),
  beat('hub ar', 7, 'hub_ar', 3.3, 'IN ARABIC TOO', 'Players can ask in Arabic. HUB adapts its tone to the player’s age and experience.', { cam: { x: 0.8, y: 0.42, zoom: 1.6 } }),
  {
    name: 'architecture',
    len: 10,
    node: (
      <>
        <AbsoluteFill style={{ background: INK }} />
        <Architecture />
      </>
    ),
  },
  beat('parent report', 7, 'parent_report', 4, 'PARENT REPORT', 'A local learning journal becomes a printable report in Arabic, with an AI-written summary of progress.', { cam: { x: 0.38, y: 0.27, zoom: 2.0 } }),

  // ── 4. Concepts in real life ──
  section('concepts head', 3, '03', 'Not just code', 'Every concept is an idea you use everywhere — not a tool to memorize.', 'free_zoomout', 2),
  concept(4.5, 1, { concept: 'Functions', game: 'haul(pile, store) — write once, reuse for every pile.', life: 'A recipe or a checklist you follow again and again.', src: 'code_type', from: 9, cam: { x: 0.8, y: 0.45, zoom: 1.5 } }),
  concept(4.5, 2, { concept: 'Error handling', game: 'try / on error: the cart recovers when a road is blocked.', life: 'A plan B: apps that retry when the network drops.', src: 'code_type', from: 12, cam: { x: 0.8, y: 0.5, zoom: 1.5 } }),
  concept(4.5, 3, { concept: 'Monitoring', game: 'Logs show what every machine did, and when it failed.', life: 'How engineers keep servers, hospitals and banks running.', src: 'logs', from: 2, cam: { x: 0.5, y: 0.5, zoom: 1.2 } }),
  concept(4.5, 4, { concept: 'No single point of failure', game: 'One server ran the whole city — and took it down.', life: 'Why real systems keep backups and spread the load.', src: 'film', from: 40, cam: { x: 0.5, y: 0.5, zoom: 1.1 } }),

  // ── 5. Growth, tech, close ──
  {
    name: 'growth',
    len: 5,
    node: (
      <>
        <Wipe
          at={s(2.2)}
          frames={14}
          before={<Clip src="camp_small" from={1.5} camFrom={{ x: 0.5, y: 0.5, zoom: 1.1 }} camTo={{ x: 0.5, y: 0.5, zoom: 1.0 }} />}
          after={<Clip src="camp_big" from={1.5} camFrom={{ x: 0.5, y: 0.5, zoom: 1.05 }} camTo={{ x: 0.5, y: 0.5, zoom: 0.98 }} />}
        />
        <Caption kicker="GROWTH" text="As your code grows, so does the camp — from a single hut to a working town." />
      </>
    ),
  },
  {
    name: 'tech',
    len: 7,
    node: (
      <>
        <Backdrop src="free_orbit" from={6} />
        <Bullets
          heading="How it’s built"
          cols={3}
          items={[
            { title: 'Own language', text: 'REBOOT Script: our parser, interpreter and diagnostics.' },
            { title: '3D in the browser', text: 'React Three Fiber + Three.js. Nothing to install.' },
            { title: 'AI agent server', text: 'Python, FastAPI, LangGraph, LiteLLM — live online.' },
            { title: 'Deterministic sim', text: 'Fixed-step world simulation with A* pathfinding.' },
            { title: 'Code editor', text: 'CodeMirror with hints and live error checks.' },
            { title: 'AI-authored 3D assets', text: 'Models authored with Kiln through a 2-gate review.' },
          ]}
        />
      </>
    ),
  },
  {
    name: 'end',
    len: 5,
    node: (
      <>
        <Clip src="camp_big" from={3} speed={0.8} camFrom={{ x: 0.5, y: 0.5, zoom: 1.12 }} camTo={{ x: 0.5, y: 0.5, zoom: 1.0 }} blurFrom={4} blurTo={7} />
        <AbsoluteFill style={{ background: `color-mix(in srgb, ${INK} 50%, transparent)` }} />
        <SpeedLines count={50} color={AMBER} />
        <Title
          place="center"
          dim={false}
          outFrames={1}
          lines={[
            { text: 'REBOOT', size: 240, amber: true, mode: 'letters', delay: 4 },
            { text: 'PLAY IT NOW · reboot-game.3mora-tech.workers.dev', size: 40, mode: 'words', delay: 24 },
          ]}
        />
      </>
    ),
  },
];

export const DEMO_SECONDS = SEGMENTS.reduce((a, b) => a + b.len, 0);

export const Demo: React.FC = () => {
  let t = 0;
  return (
    <AbsoluteFill style={{ background: 'black' }}>
      {SEGMENTS.map((seg) => {
        const from = s(t);
        t += seg.len;
        return (
          <Sequence key={seg.name} from={from} durationInFrames={s(t) - from} name={seg.name}>
            {seg.raw ? seg.node : <Fade>{seg.node}</Fade>}
          </Sequence>
        );
      })}
      <Sequence from={s(TRAILER_SECONDS)}>
        <Finish />
      </Sequence>
    </AbsoluteFill>
  );
};
