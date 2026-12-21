import { useEffect, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { PerspectiveCamera } from '@react-three/drei';
import * as THREE from 'three';
import { SHARED_SILHOUETTE_MAT } from '../../../render/outlines';
import { sampleWorldHeight } from '../../../world/mapTerrain';
import { toWorld } from '../../cinematic/city';
import { OPENING_FILM } from '../../cinematic/opening';
import { filmRuntime } from '../../cinematic/runtime';
import { sampleCutscene } from '../../cinematic/sample';
import { useGame } from '../../store';

/** Bright late-morning light for the Home Valley overlook shot. */
const VALLEY_HOUR = 10.5;
/** Seconds per reel clip & smooth black crossfade duration at each cut boundary. */
const CLIP_SECONDS = 9.5;
const FADE_SECONDS = 0.7;

type Vec3 = [number, number, number];

interface CityClip {
  kind: 'city';
  /** Start and end timestamps in OPENING_FILM (drives districts blacking out, cars, lights & sky hour). */
  filmFrom: number;
  filmTo: number;
  /** Distant, elevated low-poly camera path in city-local coordinates. */
  posFrom: Vec3;
  posTo: Vec3;
  lookFrom: Vec3;
  lookTo: Vec3;
  fov: number;
}

interface ValleyClip {
  kind: 'valley';
  /** Distant elevated valley overlook relative to the Central Hub. */
  offsetFrom: Vec3;
  offsetTo: Vec3;
  fov: number;
}

type TitleClip = CityClip | ValleyClip;

/**
 * Curated wide, distant low-poly cinematic shots for the Start Menu backdrop reel.
 * Starts immediately with the iconic City Blackout Cascade so the player sees the
 * city losing power district-by-district from a polished high aerial vantage.
 */
const TITLE_REEL: readonly TitleClip[] = [
  // 1. The Cascade: wide elevated dusk/night pullback as the 6 city districts go dark one by one
  {
    kind: 'city',
    filmFrom: 37.0,
    filmTo: 44.8,
    posFrom: [-265, 86, 36],
    posTo: [-325, 104, 48],
    lookFrom: [38, 26, -8],
    lookTo: [42, 30, -12],
    fov: 44,
  },
  // 2. Home Valley: wide high-altitude overlook of the Central Hub & sunlit valley hills
  {
    kind: 'valley',
    offsetFrom: [88, 28, 66],
    offsetTo: [74, 24, 78],
    fov: 38,
  },
  // 3. Living City (Before the Crash): distant sunlit aerial glide down the main avenue
  {
    kind: 'city',
    filmFrom: 0.0,
    filmTo: 6.8,
    posFrom: [-355, 122, 46],
    posTo: [-280, 92, 26],
    lookFrom: [10, 48, 0],
    lookTo: [34, 34, 0],
    fov: 44,
  },
  // 4. High Skyline Panorama: sweeping high-altitude overview of the full low-poly city grid
  {
    kind: 'city',
    filmFrom: 13.0,
    filmTo: 17.8,
    posFrom: [-195, 162, 220],
    posTo: [-238, 188, 268],
    lookFrom: [40, 56, -58],
    lookTo: [40, 58, -62],
    fov: 46,
  },
];

function lerpVec(a: Vec3, b: Vec3, k: number, out: THREE.Vector3): THREE.Vector3 {
  return out.set(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k);
}

/** The title backdrop is on while the title screen shows and no cinematic is running. */
export function TitleCameraDriver() {
  const on = useGame((s) => s.screen === 'title' && !s.cinematic);
  return on ? <TitleCamera /> : null;
}

/**
 * Polished multi-shot cinematic reel behind the Start Menu: cycles smoothly between distant,
 * high-altitude low-poly shots of the City Blackout, Living City, Skyline Panorama, and Home Valley.
 */
function TitleCamera() {
  const cam = useRef<THREE.PerspectiveCamera>(null);
  const posTmp = useRef(new THREE.Vector3());
  const lookTmp = useRef(new THREE.Vector3());
  const startedAt = useRef<number | null>(null);

  useEffect(() => {
    SHARED_SILHOUETTE_MAT.visible = false;
    return () => {
      SHARED_SILHOUETTE_MAT.visible = true;
      filmRuntime.titleFilmTime = null;
      filmRuntime.titleCutFade = 0;
      if (!useGame.getState().cinematic) filmRuntime.hour = null;
    };
  }, []);

  useFrame(({ clock }) => {
    const c = cam.current;
    const st = useGame.getState();
    if (!c || !st.world) return;

    if (startedAt.current === null) startedAt.current = clock.elapsedTime;
    const elapsed = st.settings.reducedMotion ? 3.5 : Math.max(0, clock.elapsedTime - startedAt.current);
    const total = TITLE_REEL.length * CLIP_SECONDS;
    const loopT = elapsed % total;
    const clipIdx = Math.floor(loopT / CLIP_SECONDS);
    const localT = loopT - clipIdx * CLIP_SECONDS;
    const k = localT / CLIP_SECONDS;
    // Gentle ease-in-out for cinematic camera glide
    const smoothK = k * k * (3 - 2 * k);

    // Smooth crossfade veil near clip boundaries (fade in first 0.7s, fade out last 0.7s)
    if (st.settings.reducedMotion) {
      filmRuntime.titleCutFade = 0;
    } else if (localT < FADE_SECONDS) {
      filmRuntime.titleCutFade = 1 - localT / FADE_SECONDS;
    } else if (localT > CLIP_SECONDS - FADE_SECONDS) {
      filmRuntime.titleCutFade = (localT - (CLIP_SECONDS - FADE_SECONDS)) / FADE_SECONDS;
    } else {
      filmRuntime.titleCutFade = 0;
    }

    const clip = TITLE_REEL[clipIdx];
    if (clip.kind === 'city') {
      const filmT = THREE.MathUtils.lerp(clip.filmFrom, clip.filmTo, k);
      filmRuntime.titleFilmTime = filmT;
      const frame = sampleCutscene(OPENING_FILM, filmT, { reducedMotion: st.settings.reducedMotion });
      filmRuntime.hour = frame.hour;

      const pLocal = lerpVec(clip.posFrom, clip.posTo, smoothK, posTmp.current);
      const lLocal = lerpVec(clip.lookFrom, clip.lookTo, smoothK, lookTmp.current);
      const pw = toWorld(pLocal.x, pLocal.z);
      const lw = toWorld(lLocal.x, lLocal.z);
      c.position.set(pw.x, pLocal.y, pw.z);
      c.lookAt(lw.x, lLocal.y, lw.z);
      if (Math.abs(c.fov - clip.fov) > 0.05) {
        c.fov = clip.fov;
        c.updateProjectionMatrix();
      }
    } else {
      filmRuntime.titleFilmTime = null;
      filmRuntime.hour = VALLEY_HOUR;

      const hub = st.world.buildings.find((b) => b.type === 'hub');
      const hx = hub ? hub.x : -10;
      const hz = hub ? hub.z : -6;
      const off = lerpVec(clip.offsetFrom, clip.offsetTo, smoothK, posTmp.current);
      const px = hx + off.x;
      const pz = hz + off.z;
      const py = sampleWorldHeight(px, pz) + off.y;
      const hy = sampleWorldHeight(hx, hz);
      c.position.set(px, py, pz);
      c.lookAt(hx - 14, hy + 4, hz - 8);
      if (Math.abs(c.fov - clip.fov) > 0.05) {
        c.fov = clip.fov;
        c.updateProjectionMatrix();
      }
    }
  });

  return <PerspectiveCamera ref={cam} makeDefault fov={44} near={0.8} far={1800} />;
}
