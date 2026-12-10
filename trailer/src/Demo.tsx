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

  // ── 1. Problem & vision ──
  {
    name: 'problem',
    len: 9,
    node: (
      <>
        <Backdrop src="code_type" from={6} />
        <Bullets
          heading="The problem"
          items={[
            { title: 'Code feels abstract', text: 'Beginners learn syntax, but never see what a program actually does.' },
            { title: 'Tools, not ideas', text: 'Tutorials teach a language. They rarely teach the thinking behind it.' },
            { title: 'No reason to care', text: 'Exercises have no stakes, so motivation fades fast.' },
            { title: 'Hard to debug', text: 'When code fails, beginners cannot see why.' },
          ]}
        />
      </>
    ),
  },
  {
    name: 'vision',
    len: 8,
    node: (
      <>
        <Backdrop src="camp_big" from={2} />
        <SectionTitle
          n="OUR VISION"
          title="Learn to code by rebuilding a world"
          sub="A software failure broke the machines that ran the city. You fix it by reading, writing and debugging their code."
        />
      </>
    ),
  },
  {
    name: 'pillars',
    len: 10,
    node: (
      <>
        <Backdrop src="free_orbit" from={3} />
        <Bullets
          heading="Design pillars"
          cols={3}
          items={[
            { title: 'Real bugs, real stakes', text: 'Every challenge is a faulty program you can watch fail in the world.' },
            { title: 'One concept at a time', text: 'Each idea starts in its simplest form and grows with the settlement.' },
            { title: 'Plain, real code', text: 'Reads like English, uses real programming words that carry over.' },
            { title: 'See, step, rewind', text: 'Programs run visibly. Pause, step line by line, fix, run again.' },
            { title: 'Automate, don’t micromanage', text: 'Every building and machine is programmable. People never are.' },
            { title: 'Fun first', text: 'Building and growing the camp is fun on its own. Code is your superpower.' },
          ]}
        />
      </>
    ),
  },

  // ── 2. Story ──
  section('story head', 3.5, '01', 'The story', 'One city. One server. One bad update.', 'title_reel', 17.4),
  beat('story city', 7, 'film', 3, 'THE CITY', 'Everything in the city ran on MERIDIAN — one central server.', { cam: { x: 0.5, y: 0.5, zoom: 1.05 } }),
  beat('story blackout', 7, 'film', 38.5, 'THE FAILURE', 'An update failed. With a single point of failure, the whole city went dark at once.', { cam: { x: 0.5, y: 0.5, zoom: 1.05 } }),
  beat('story valley', 6, 'film', 55, 'THREE WEEKS LATER', 'You were the engineer who signed off on that update. Now you rebuild — one program at a time.', { cam: { x: 0.5, y: 0.5, zoom: 1.05 } }),

  // ── 3. Core loop ──
  section('loop head', 3.5, '02', 'Gameplay', 'Find a problem. Write code. Watch the camp change.', 'carts_auto', 2),
  beat('brief', 6, 'g_brief', 2, 'A REAL PROBLEM', 'Every mission is a problem in the camp: a hub that overflows, a cart that never stops, a generator out of power.', { cam: { x: 0.5, y: 0.5, zoom: 1.25 } }),
  beat('cards', 7, 'cards', 1.5, 'STEP 1 · CODE BLOCKS', 'Beginners start by snapping instruction cards together. No typing, no syntax errors.', { cam: CODE }),
  beat('text', 5.5, 'code_t1', 0.6, 'STEP 2 · TEXT CODE', 'The same program as real text. The cards were code all along.', { cam: CODE }),
  beat('run', 14, 'g_run', 3, 'STEP 3 · RUN, STEP, DEBUG', 'Run it in the world. Pause and step line by line: the highlighted line is what the cart is doing right now.', { cam: { x: 0.7, y: 0.5, zoom: 1.25 } }),
  beat('auto', 7, 'carts_auto', 1, 'THE WORLD RUNS YOUR CODE', 'Carts follow your program on their own. Fix the code, and the whole supply chain fixes itself.', { cam: { x: 0.5, y: 0.5, zoom: 1.15 }, speed: 1.5 }),
  beat('buildings', 7, 'building_type', 1, 'BUILDINGS ARE PROGRAMMABLE', 'The workshop decides what to craft and where to send it — with conditions you write.', { cam: { x: 0.75, y: 0.45, zoom: 1.35 } }),

  // ── 4. Learning ──
  section('learn head', 3.5, '03', 'Learning', 'Every concept is earned inside the game.', 'docs_diagram', 3),
  beat('docs', 8, 'docs_diagram', 1, 'KNOWLEDGE LIBRARY', 'Each concept gets a page: plain explanation, code that builds on what you know, and an illustrated step-by-step in the valley.', { cam: { x: 0.5, y: 0.45, zoom: 1.3 } }),
  beat('radio', 7, 'mg_radio', 1, 'PUZZLE · ENCODING', 'Decode the radio tower signal: how numbers and text become bits.', { cam: { x: 0.5, y: 0.5, zoom: 1.4 } }),
  beat('gates', 7, 'mg_gates', 1, 'PUZZLE · LOGIC GATES', 'Wire the generator circuit with AND, OR and NOT — the logic inside every chip.', { cam: { x: 0.5, y: 0.5, zoom: 1.4 } }),

  // ── 5. Concepts in real life ──
  section('concepts head', 4, '04', 'Not just code', 'Every concept is an idea you can use anywhere — not a tool to memorize.', 'free_zoomout', 2),
  concept(5.5, 1, { concept: 'Loops', game: 'A cart repeats its supply route forever.', life: 'Bus routes, factory lines, a washing-machine cycle.', src: 'carts_auto', from: 3, speed: 1.5 }),
  concept(5.5, 2, { concept: 'Conditions', game: '“if hub is full: go to warehouse”', life: 'Traffic lights, thermostats, every decision you plan ahead.', src: 'code_t2', from: 7, cam: { x: 0.8, y: 0.42, zoom: 1.6 } }),
  concept(5.5, 3, { concept: 'Functions', game: 'haul(pile, store) — write once, reuse for every pile.', life: 'A recipe or a checklist you follow again and again.', src: 'code_type', from: 9, cam: { x: 0.8, y: 0.45, zoom: 1.5 } }),
  concept(5.5, 4, { concept: 'Error handling', game: 'try / on error: the cart recovers when a road is blocked.', life: 'A plan B: apps that retry when the network drops.', src: 'code_type', from: 12, cam: { x: 0.8, y: 0.5, zoom: 1.5 } }),
  concept(5.5, 5, { concept: 'Encoding', game: 'Decode the radio signal bit by bit.', life: 'QR codes, Wi-Fi, Morse code, every photo on your phone.', src: 'mg_radio', from: 3, cam: { x: 0.5, y: 0.5, zoom: 1.6 } }),
  concept(5.5, 6, { concept: 'Logic gates', game: 'Wire the generator circuit.', life: 'Every chip in every computer is built from them.', src: 'mg_gates', from: 3, cam: { x: 0.5, y: 0.5, zoom: 1.6 } }),
  concept(5.5, 7, { concept: 'Monitoring', game: 'Logs show what every machine did, and when it failed.', life: 'How real engineers keep servers, hospitals and banks running.', src: 'logs', from: 2, cam: { x: 0.5, y: 0.5, zoom: 1.2 } }),
  concept(5.5, 8, { concept: 'No single point of failure', game: 'One server ran the whole city — and took it down.', life: 'Why real systems keep backups and spread the load.', src: 'film', from: 40, cam: { x: 0.5, y: 0.5, zoom: 1.1 } }),

  // ── 6. Settlement & world ──
  section('world head', 3.5, '05', 'A living settlement', 'Build, run the economy, explore.', 'camp_big', 1),
  beat('shop', 6, 'shop', 1.5, 'BUILD', 'Place buildings with real requirements: power, storage, roads.', { cam: { x: 0.5, y: 0.55, zoom: 1.15 } }),
  beat('report', 6, 'report', 1.5, 'ECONOMY', 'Materials, power and storage flow between buildings. Better code means a stronger economy.', { cam: { x: 0.5, y: 0.5, zoom: 1.05 } }),
  beat('logs', 6, 'logs', 1.5, 'MONITORING', 'The log console shows every machine’s output, warnings and errors.', { cam: { x: 0.5, y: 0.5, zoom: 1.1 } }),
  beat('explore', 7, 'buggy_close', 2.5, 'EXPLORE', 'Drive the rover out into the valley to find salvage and new zones.', { cam: { x: 0.5, y: 0.5, zoom: 1.2 } }),
  {
    name: 'growth',
    len: 6,
    node: (
      <>
        <Wipe
          at={s(2.6)}
          frames={14}
          before={<Clip src="camp_small" from={1.5} camFrom={{ x: 0.5, y: 0.5, zoom: 1.1 }} camTo={{ x: 0.5, y: 0.5, zoom: 1.0 }} />}
          after={<Clip src="camp_big" from={1.5} camFrom={{ x: 0.5, y: 0.5, zoom: 1.05 }} camTo={{ x: 0.5, y: 0.5, zoom: 0.98 }} />}
        />
        <Caption kicker="GROWTH" text="As your code grows, so does the camp — from a single hut to a working town." />
      </>
    ),
  },

  // ── 7. AI & tech ──
  section('ai head', 3.5, '06', 'HUB · the AI tutor', 'An agent that sees your game and guides you — without giving away the answer.', 'code_type', 8),
  {
    name: 'architecture',
    len: 13,
    node: (
      <>
        <AbsoluteFill style={{ background: INK }} />
        <Architecture />
      </>
    ),
  },
  {
    name: 'tech',
    len: 9,
    node: (
      <>
        <Backdrop src="free_orbit" from={6} />
        <Bullets
          heading="How it’s built"
          cols={3}
          items={[
            { title: 'Own language', text: 'REBOOT Script: our parser, interpreter and diagnostics, in TypeScript.' },
            { title: '3D in the browser', text: 'React Three Fiber + Three.js. No install, runs on a laptop.' },
            { title: 'Code editor', text: 'CodeMirror with highlighting, hints and live error checks.' },
            { title: 'Deterministic sim', text: 'Fixed-step world simulation with A* pathfinding.' },
            { title: 'AI agent server', text: 'Python, FastAPI, LiteLLM; tool-calling loop with memory.' },
            { title: 'AI-authored 3D assets', text: 'Models authored with Kiln through a 2-gate review pipeline.' },
          ]}
        />
      </>
    ),
  },

  // ── 8. Impact & close ──
  {
    name: 'impact',
    len: 9,
    node: (
      <>
        <Backdrop src="camp_big" from={3} />
        <Bullets
          heading="Impact & what’s next"
          items={[
            { title: 'For beginners', text: 'Learn the ideas behind programming, not just a syntax — and see them work.' },
            { title: 'For schools', text: 'Missions map to concepts, so teachers can follow each student’s progress.' },
            { title: 'Scales by content', text: 'New concepts are new missions, library pages and puzzles on the same engine.' },
            { title: 'Next', text: 'Host HUB online, more chapters, Arabic interface, classroom dashboard.' },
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
            { text: 'CODE THE CITY BACK TO LIFE.', size: 52, mode: 'words', delay: 24 },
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
