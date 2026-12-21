import { useEffect, useRef } from 'react';
import { SHARED_SILHOUETTE_MAT } from '../../../render/outlines';
import { useFrame } from '@react-three/fiber';
import { PerspectiveCamera } from '@react-three/drei';
import * as THREE from 'three';
import { filmGroundHeight } from '../../cinematic/ground';
import { play } from '../../audio/sfx';
import { OPENING_FILM } from '../../cinematic/opening';
import {
  beginFilmClock,
  filmElapsed,
  filmRuntime,
  filmWaitingToStart,
  finishOpeningFilm,
} from '../../cinematic/runtime';
import { eventsBetween, sampleCamera, sampleCutscene } from '../../cinematic/sample';
import type { GameWorld } from '../../sim/world';
import { useGame } from '../../store';

/** While the opening film plays: a perspective camera on the film's track, and the hero on its path. */
export function FilmDriver({
  world,
  focusRef,
}: {
  world: GameWorld;
  focusRef: React.MutableRefObject<THREE.Vector3>;
}) {
  const film = useGame((s) => s.cinematic?.kind === 'film');
  return film ? <FilmCamera world={world} focusRef={focusRef} /> : null;
}

/**
 * Mount inside the scene's Suspense boundary: it only runs once every model has loaded. It then
 * compiles the shaders for the film camera and starts the film clock a few frames later.
 */
export function FilmClockStarter() {
  const frames = useRef(0);
  useFrame(({ gl, scene, camera }) => {
    if (!filmWaitingToStart()) {
      frames.current = 0;
      return;
    }
    frames.current += 1;
    if (frames.current === 1) gl.compile(scene, camera);
    if (frames.current >= 4) beginFilmClock();
  });
  return null;
}

function FilmCamera({
  world,
  focusRef,
}: {
  world: GameWorld;
  focusRef: React.MutableRefObject<THREE.Vector3>;
}) {
  const cam = useRef<THREE.PerspectiveCamera>(null);
  const lastT = useRef(-1);

  // No ink outlines in the film: every outline hull (models and map props) shares this one material.
  useEffect(() => {
    SHARED_SILHOUETTE_MAT.visible = false;
    return () => {
      SHARED_SILHOUETTE_MAT.visible = true;
    };
  }, []);

  useFrame(() => {
    const st = useGame.getState();
    const c = st.cinematic;
    const camera = cam.current;
    if (!c || c.kind !== 'film' || !camera) return;
    // Until the film clock starts, `started` is +Infinity: hold the first frame instead of
    // sampling -Infinity (that gave the camera and the hero NaN positions for a few frames).
    const t = Math.max(0, filmElapsed(c.started));
    const f = sampleCutscene(OPENING_FILM, t, { reducedMotion: st.settings.reducedMotion });

    const [px, py, pz] = f.camera.pos;
    const [lx, ly, lz] = f.camera.look;
    camera.position.set(px, filmGroundHeight(px, pz) + py, pz);
    // A faint hand-held drift, so even held frames breathe (none with reduced motion).
    if (!st.settings.reducedMotion) {
      camera.position.x += Math.sin(t * 0.63) * 0.05 + Math.sin(t * 1.71) * 0.015;
      camera.position.y += Math.sin(t * 0.91 + 1) * 0.035;
      camera.position.z += Math.cos(t * 0.77) * 0.05;
    }
    camera.lookAt(lx, filmGroundHeight(lx, lz) + ly, lz);
    if (Math.abs(camera.fov - f.camera.fov) > 0.01) {
      camera.fov = f.camera.fov;
      camera.updateProjectionMatrix();
    }

    const h = world.hero;
    const walking = f.hero.clip === 'Walk_Loop';
    h.x = f.hero.x;
    h.z = f.hero.z;
    h.yaw = f.hero.yaw;
    h.clip = f.hero.clip;
    h.speed = walking ? 2 : 0;
    h.path = [];
    h.task = { kind: 'none' };
    // Shadows follow the hero in the valley and whatever the camera looks at on the city set.
    // On the city set the shadow area stays put for a whole shot (it would crawl if it followed
    // a moving camera).
    if (f.onCity && f.shot) {
      const [sx, , sz] = sampleCamera(OPENING_FILM.camera, f.shot.start + 0.001).look;
      focusRef.current.set(sx, 0, sz);
    } else focusRef.current.set(h.x, filmGroundHeight(h.x, h.z), h.z);
    filmRuntime.hour = f.hour;

    for (const e of eventsBetween(OPENING_FILM, lastT.current, t)) play(e.sfx);
    lastT.current = t;
    if (t >= OPENING_FILM.duration) finishOpeningFilm(world);
  });

  // near 0.6: depth precision across a 1.5 km city view (a smaller near plane makes far roads flicker).
  return <PerspectiveCamera ref={cam} makeDefault fov={42} near={0.6} far={1500} />;
}
