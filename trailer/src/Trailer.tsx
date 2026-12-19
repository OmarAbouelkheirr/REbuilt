import React, { createContext, useContext } from 'react';
import { AbsoluteFill, interpolate, Sequence, useCurrentFrame } from 'remotion';
import { Clip } from './Clip';
import { Counter, Finish, Flash, Glitch, LightLeak, Shake, SpeedLines } from './Fx';
import { AMBER, DISPLAY, INK, loadFonts, s, WHITE } from './theme';
import { Pill, Title } from './Title';
import { Split, Wipe, ZoomThrough } from './Transitions';
import { ConceptCard } from './Slides';

loadFonts();

/** Seconds added to every `At` inside a <Shift>, so a segment can be inserted without retiming the rest. */
const ShiftCtx = createContext(0);
const Shift: React.FC<{ by: number; children: React.ReactNode }> = ({ by, children }) => {
  const base = useContext(ShiftCtx);
  return <ShiftCtx.Provider value={base + by}>{children}</ShiftCtx.Provider>;
};

/** A layer that lives from `at` for `len` seconds. */
const At: React.FC<{ at: number; len: number; children: React.ReactNode; name?: string }> = ({ at, len, children, name }) => {
  const shift = useContext(ShiftCtx);
  return (
    <Sequence from={s(at + shift)} durationInFrames={s(len)} name={name}>
      {children}
    </Sequence>
  );
};

/** Programming concepts and where they live outside the game (trailer montage). */
export const TRAILER_CONCEPTS = [
  { concept: 'Loops', game: 'Carts repeat a supply route on their own', life: 'Every routine: delivery routes, factory lines', src: 'carts_auto', from: 3, speed: 2 },
  { concept: 'Conditions', game: '"if hub is full: go to warehouse"', life: 'Every decision: traffic lights, thermostats', src: 'code_t2', from: 7, cam: { x: 0.8, y: 0.42, zoom: 1.6 } },
  { concept: 'Encoding', game: 'Decode the radio tower signal', life: 'QR codes, Wi-Fi, Morse code', src: 'mg_radio', from: 3, cam: { x: 0.5, y: 0.5, zoom: 1.6 } },
  { concept: 'Logic gates', game: 'Wire the generator circuit', life: 'Every chip in your phone', src: 'mg_gates', from: 3, cam: { x: 0.5, y: 0.5, zoom: 1.6 } },
];
/** HUB, the AI tutor: question → answer, then the same in Arabic. */
const AI_START = 19.8;
const AI_LEN = 5.4;
const CONCEPT_START = AI_START + AI_LEN;
const CONCEPT_HEAD = 1.4;
const CONCEPT_CARD = 1.8;
const CONCEPT_LEN = CONCEPT_HEAD + TRAILER_CONCEPTS.length * CONCEPT_CARD;

/** Glitch whose strength ramps up then cuts out, around a footage shot. */
const GlitchShot: React.FC<{ children: React.ReactNode; peak: number }> = ({ children, peak }) => {
  const f = useCurrentFrame();
  const a = interpolate(f, [peak - 10, peak, peak + 4, peak + 8], [0, 1, 0.6, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });
  const flicker = f > peak - 14 && f < peak + 8 && f % 3 === 0 ? 0.25 : 0;
  return (
    <AbsoluteFill style={{ filter: `brightness(${1 - flicker})` }}>
      <Glitch amount={a}>{children}</Glitch>
    </AbsoluteFill>
  );
};

/** Code panel framing (the terminal sits on the right of the screen). */
const CODE_CAM = { x: 0.8, y: 0.42, zoom: 1.7 };

export const TRAILER_SECONDS = 50.2 + AI_LEN + CONCEPT_LEN;

export const Trailer: React.FC = () => {
  return (
    <AbsoluteFill style={{ background: 'black' }}>
      {/* ACT 1 — the fall */}
      <At at={0} len={2.9} name="1 meridian">
        <Clip src="title_reel" from={17.4} camFrom={{ x: 0.45, y: 0.5, zoom: 1.25 }} camTo={{ x: 0.55, y: 0.5, zoom: 1.08 }} softIn={12} />
        <Title
          place="center"
          lines={[
            { text: 'ONE CITY. ONE SERVER.', size: 64, mode: 'words', delay: 8 },
            { text: 'MERIDIAN', size: 190, amber: true, mode: 'letters', delay: 22 },
          ]}
        />
      </At>
      <At at={2.9} len={2.6} name="2 lights out">
        <Shake at={s(1.95)} strength={18}>
          <GlitchShot peak={s(1.95)}>
            {/* The real blackout from the opening film, 3× so it reads in two seconds. */}
            <Clip src="film" from={37.6} speed={3} grade="night" camFrom={{ x: 0.5, y: 0.5, zoom: 1.05 }} camTo={{ x: 0.5, y: 0.52, zoom: 1.22 }} />
          </GlitchShot>
        </Shake>
        <Sequence from={s(1.9)}>
          <Title place="center" lines={[{ text: 'OFFLINE', size: 240, amber: true, mode: 'slam' }]} outFrames={4} />
        </Sequence>
      </At>
      <At at={5.4} len={0.55} name="flash">
        <Flash color="amber" peakAt={4} />
      </At>
      <At at={5.5} len={2.5} name="3 valley">
        <Clip src="title_reel" from={32.3} camFrom={{ x: 0.5, y: 0.55, zoom: 1.3 }} camTo={{ x: 0.5, y: 0.5, zoom: 1.08 }} />
        <LightLeak />
        <Title
          place="center"
          lines={[
            { text: '3 WEEKS LATER', size: 58, mode: 'words', delay: 4 },
            { text: 'REBUILD', size: 200, amber: true, mode: 'slam', delay: 12 },
          ]}
        />
      </At>
      <At at={7.7} len={1.3} name="zoom-through CODE">
        <ZoomThrough id="code" text="CODE" size={300} next={<Clip src="cards" from={1.2} camFrom={CODE_CAM} grade="none" />} />
      </At>

      {/* ACT 2 — learn step by step: blocks → code → puzzles → docs */}
      <At at={9.0} len={2.4} name="4 cards">
        <Clip src="cards" from={2.5} speed={1.3} camFrom={CODE_CAM} camTo={{ x: 0.8, y: 0.48, zoom: 1.5 }} grade="none" />
        <Pill icon="1" label="CODE BLOCKS" place="top-left" delay={2} />
        <Title place="bottom-left" lines={[{ text: 'START WITH', size: 60, mode: 'words' }, { text: 'CODE BLOCKS', size: 140, amber: true, mode: 'slam', delay: 6 }]} />
      </At>
      <At at={11.4} len={2.0} name="5 first code">
        <Clip src="code_t1" from={0.9} speed={1.2} camFrom={CODE_CAM} camTo={{ x: 0.8, y: 0.42, zoom: 1.6 }} whipIn={6} grade="none" />
        <Pill icon="2" label="TEXT CODE" place="top-left" delay={2} />
        <Title place="bottom-left" lines={[{ text: 'THEN', size: 60, mode: 'words' }, { text: 'REAL CODE', size: 140, amber: true, mode: 'slam', delay: 5 }]} />
      </At>
      <At at={13.4} len={2.0} name="6 radio encoding">
        <Clip src="mg_radio" from={2} camFrom={{ x: 0.5, y: 0.5, zoom: 1.75 }} camTo={{ x: 0.5, y: 0.5, zoom: 1.5 }} whipIn={6} grade="none" />
        <Pill icon="📡" label="RADIO TOWER" place="top-left" delay={2} />
        <Title place="bottom" lines={[{ text: 'CRACK THE', size: 60, mode: 'words' }, { text: 'ENCODING', size: 150, amber: true, mode: 'slam', delay: 5 }]} />
      </At>
      <At at={15.4} len={2.0} name="7 logic gates">
        <Clip src="mg_gates" from={2.5} camFrom={{ x: 0.5, y: 0.5, zoom: 1.7 }} camTo={{ x: 0.5, y: 0.48, zoom: 1.45 }} whipIn={6} grade="none" />
        <Pill icon="⚡" label="GENERATOR" place="top-left" delay={2} />
        <Title place="bottom" lines={[{ text: 'WIRE THE', size: 60, mode: 'words' }, { text: 'LOGIC GATES', size: 150, amber: true, mode: 'slam', delay: 5 }]} />
      </At>
      <At at={17.4} len={2.4} name="8 docs diagram">
        <Clip src="docs_diagram" from={3.2} camFrom={{ x: 0.5, y: 0.42, zoom: 1.7 }} camTo={{ x: 0.5, y: 0.5, zoom: 1.45 }} whipIn={6} grade="none" />
        <Pill icon="📖" label="LIBRARY" place="top-left" delay={2} />
        <Title place="bottom" lines={[{ text: 'LEARN FROM', size: 60, mode: 'words' }, { text: 'THE DOCS', size: 150, amber: true, mode: 'slam', delay: 5 }]} />
      </At>

      {/* AI — HUB sees your game and coaches you */}
      <At at={AI_START} len={0.5} name="ai flash">
        <Flash color="amber" peakAt={3} />
      </At>
      <At at={AI_START} len={3.0} name="ai ask">
        <Clip src="hub_en" from={5.2} speed={1.1} camFrom={{ x: 0.86, y: 0.3, zoom: 2.3 }} camTo={{ x: 0.86, y: 0.32, zoom: 2.05 }} grade="none" />
        <Pill icon="🤖" label="HUB · AI AGENT" place="top-left" delay={2} />
        <Title place="bottom-left" lines={[{ text: 'STUCK?', size: 64, mode: 'words' }, { text: 'ASK HUB', size: 170, amber: true, mode: 'slam', delay: 6 }]} />
      </At>
      <At at={AI_START + 3.0} len={2.4} name="ai arabic">
        <Clip src="hub_ar" from={4.3} camFrom={{ x: 0.86, y: 0.4, zoom: 2.2 }} camTo={{ x: 0.86, y: 0.42, zoom: 2.0 }} whipIn={6} grade="none" />
        <Title place="bottom-left" lines={[{ text: 'SEES YOUR CODE · SPEAKS ARABIC', size: 44, mode: 'words' }, { text: 'NEVER GIVES THE ANSWER', size: 78, amber: true, mode: 'slam', delay: 8 }]} />
      </At>

      {/* CONCEPTS — not just code: ideas you use everywhere */}
      <At at={CONCEPT_START} len={CONCEPT_HEAD} name="concepts head">
        <AbsoluteFill style={{ background: INK }} />
        <SpeedLines count={40} color={AMBER} />
        <Title
          place="center"
          dim={false}
          lines={[
            { text: 'NOT JUST CODE', size: 70, mode: 'words' },
            { text: 'IDEAS YOU USE EVERYWHERE', size: 104, amber: true, mode: 'slam', delay: 8 },
          ]}
        />
      </At>
      {TRAILER_CONCEPTS.map((c, i) => (
        <At key={c.concept} at={CONCEPT_START + CONCEPT_HEAD + i * CONCEPT_CARD} len={CONCEPT_CARD} name={`concept ${c.concept}`}>
          <ConceptCard {...c} />
        </At>
      ))}

      <Shift by={AI_LEN + CONCEPT_LEN}>
      {/* ACT 3 — code solves the camp's problems */}
      <At at={19.8} len={2.8} name="9 problem → fix">
        <Clip src="code_t2" from={0.9} speed={1.6} camFrom={CODE_CAM} camTo={{ x: 0.8, y: 0.5, zoom: 1.55 }} whipIn={6} grade="none" />
        <Title place="top-left" lines={[{ text: 'HUB KEEPS FILLING UP?', size: 58, mode: 'words' }]} />
        <Sequence from={s(1.0)}>
          <Title place="bottom-left" lines={[{ text: 'CODE THE FIX', size: 140, amber: true, mode: 'slam' }]} />
        </Sequence>
      </At>
      <At at={22.6} len={3.2} name="10 split code→camp">
        <Split
          badge="→"
          leftShift={-44}
          leftLabel="YOUR FIX"
          rightLabel="THE CAMP"
          left={<Clip src="code_t2" from={7} camFrom={{ x: 0.82, y: 0.45, zoom: 1.6 }} grade="none" />}
          right={<Clip src="carts_auto" from={2} speed={1.5} camFrom={{ x: 0.5, y: 0.5, zoom: 1.25 }} camTo={{ x: 0.5, y: 0.5, zoom: 1.1 }} />}
        />
        <Sequence from={s(1.2)}>
          <Title place="bottom" dim={false} lines={[{ text: 'WATCH IT RUN', size: 120, amber: true, mode: 'slam' }]} />
        </Sequence>
      </At>
      <At at={25.8} len={2.4} name="11 building code">
        <Clip src="building_type" from={1.2} speed={1.3} camFrom={{ x: 0.82, y: 0.42, zoom: 1.75 }} camTo={{ x: 0.75, y: 0.45, zoom: 1.4 }} whipIn={7} grade="none" />
        <Title place="bottom-left" lines={[{ text: 'PROGRAM', size: 60, mode: 'words' }, { text: 'BUILDINGS', size: 150, amber: true, mode: 'slam', delay: 5 }]} />
      </At>
      <At at={28.2} len={2.4} name="12 carts auto">
        <Clip src="carts_auto" from={4} speed={2.5} camFrom={{ x: 0.5, y: 0.5, zoom: 1.0 }} camTo={{ x: 0.5, y: 0.5, zoom: 1.25 }} softIn={5} />
        <Pill icon="⏱" label="TIME-LAPSE ×3" place="top-left" delay={2} />
        <Title place="bottom" lines={[{ text: 'MACHINES THAT', size: 60, mode: 'words' }, { text: 'RUN THEMSELVES', size: 130, amber: true, mode: 'slam', delay: 6 }]} />
      </At>
      <At at={30.6} len={1.9} name="13 shop">
        <Clip src="shop" from={2} camFrom={{ x: 0.5, y: 0.6, zoom: 1.3 }} camTo={{ x: 0.5, y: 0.6, zoom: 1.12 }} whipIn={7} grade="none" />
        <Title place="bottom" lines={[{ text: 'BUILD', size: 190, amber: true, mode: 'slam', delay: 3 }]} />
      </At>
      <At at={32.5} len={2.1} name="14 economy">
        <Clip src="report" from={2.2} camFrom={{ x: 0.5, y: 0.5, zoom: 1.0 }} camTo={{ x: 0.5, y: 0.48, zoom: 1.15 }} whipIn={6} grade="none" />
        <AbsoluteFill style={{ background: `linear-gradient(90deg, color-mix(in srgb, ${INK} 75%, transparent), transparent 45%)` }} />
        <Counter to={320} label="STORAGE" x={120} y={300} delay={3} />
        <Counter to={85} label="KILOWATTS" suffix=" kW" x={120} y={460} delay={8} />
        <Title place="bottom-left" dim={false} lines={[{ text: 'RUN THE ECONOMY', size: 110, amber: true, mode: 'slam', delay: 2 }]} />
      </At>
      <At at={34.6} len={2.8} name="15 explore">
        <Shake at={2} strength={10}>
          <Clip src="buggy_close" from={3.5} speed={1.3} camFrom={{ x: 0.5, y: 0.5, zoom: 1.35 }} camTo={{ x: 0.5, y: 0.5, zoom: 1.1 }} whipIn={7} whipOut={6} />
        </Shake>
        <SpeedLines count={36} color={WHITE} />
        <Title place="bottom" lines={[{ text: 'DRIVE OUT &', size: 60, mode: 'words' }, { text: 'EXPLORE', size: 170, amber: true, mode: 'slam', delay: 5 }]} />
      </At>
      <At at={37.4} len={2.2} name="16 scale up">
        <Clip src="code_type" from={2.2} speed={2.6} camFrom={CODE_CAM} camTo={{ x: 0.8, y: 0.55, zoom: 1.5 }} whipIn={6} grade="none" />
        <Title place="bottom-left" lines={[{ text: 'BIGGER CAMP,', size: 60, mode: 'words' }, { text: 'SMARTER CODE', size: 130, amber: true, mode: 'slam', delay: 5 }]} />
      </At>

      {/* GROWTH — before / after */}
      <At at={39.6} len={3.5} name="17 camp → city">
        <Wipe
          at={s(1.5)}
          frames={12}
          before={<Clip src="camp_small" from={2} camFrom={{ x: 0.5, y: 0.5, zoom: 1.15 }} camTo={{ x: 0.5, y: 0.5, zoom: 1.0 }} />}
          after={<Clip src="camp_big" from={2} camFrom={{ x: 0.5, y: 0.5, zoom: 1.1 }} camTo={{ x: 0.5, y: 0.5, zoom: 0.98 }} />}
        />
        <Sequence durationInFrames={s(1.5)}>
          <Title place="bottom" lines={[{ text: 'FROM A CAMP…', size: 110, mode: 'words' }]} outFrames={5} />
        </Sequence>
        <Sequence from={s(1.7)}>
          <Title place="bottom" lines={[{ text: '…TO A CITY', size: 150, amber: true, mode: 'slam' }]} />
        </Sequence>
      </At>
      <At at={43.1} len={3.4} name="18 small code → big code">
        <Wipe
          at={s(1.4)}
          frames={12}
          before={<Clip src="code_t1" from={5} grade="none" camFrom={{ x: 0.8, y: 0.45, zoom: 1.6 }} camTo={{ x: 0.8, y: 0.45, zoom: 1.55 }} />}
          after={<Clip src="code_type" from={10} grade="none" camFrom={{ x: 0.8, y: 0.45, zoom: 1.55 }} camTo={{ x: 0.8, y: 0.45, zoom: 1.45 }} />}
        />
        <Sequence durationInFrames={s(1.4)}>
          <Title place="bottom-left" lines={[{ text: 'FROM 4 LINES…', size: 100, mode: 'words' }]} outFrames={5} />
        </Sequence>
        <Sequence from={s(1.6)}>
          <Title place="bottom-left" lines={[{ text: '…TO REAL SYSTEMS', size: 130, amber: true, mode: 'slam' }]} />
        </Sequence>
      </At>

      {/* END — logo */}
      <At at={46.4} len={0.5} name="flash 2">
        <Flash color="white" peakAt={3} />
      </At>
      <At at={46.5} len={3.7} name="19 logo">
        <Clip src="camp_big" from={3} speed={0.8} camFrom={{ x: 0.5, y: 0.5, zoom: 1.15 }} camTo={{ x: 0.5, y: 0.5, zoom: 1.0 }} blurFrom={3} blurTo={7} />
        <AbsoluteFill style={{ background: `color-mix(in srgb, ${INK} 45%, transparent)` }} />
        <SpeedLines count={60} color={AMBER} />
        <Title
          place="center"
          dim={false}
          outFrames={1}
          lines={[
            { text: 'REBOOT', size: 260, amber: true, mode: 'letters', delay: 4 },
            { text: 'CODE THE CITY BACK TO LIFE.', size: 54, mode: 'words', delay: 26 },
          ]}
        />
        <Sequence from={s(1.4)}>
          <AbsoluteFill style={{ justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 60 }}>
            <div style={{ fontFamily: DISPLAY, fontWeight: 600, fontSize: 24, letterSpacing: 4, color: WHITE, opacity: 0.8 }}>
              AI SUMMIT 2026 HACKATHON · 3D ASSETS AUTHORED WITH KILN · SKY, TERRAIN &amp; FAR CITY ARE PROCEDURAL
            </div>
          </AbsoluteFill>
        </Sequence>
      </At>

      </Shift>

      <Finish />
    </AbsoluteFill>
  );
};
