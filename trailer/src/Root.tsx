import React from 'react';
import { Composition } from 'remotion';
import { FPS, H, W } from './theme';
import { Trailer, TRAILER_SECONDS } from './Trailer';
import { Demo, DEMO_SECONDS } from './Demo';

export const Root: React.FC = () => (
  <>
    <Composition id="Trailer" component={Trailer} durationInFrames={Math.round(TRAILER_SECONDS * FPS)} fps={FPS} width={W} height={H} />
    <Composition id="Demo" component={Demo} durationInFrames={Math.round(DEMO_SECONDS * FPS)} fps={FPS} width={W} height={H} />
  </>
);
