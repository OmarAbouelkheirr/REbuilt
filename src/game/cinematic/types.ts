import type { Sfx } from '../audio/sfx';
import type { CharacterClip } from '../sim/types';

/** Easing used between two keys (applied to the segment that starts at the key). */
export type Ease = 'linear' | 'inOut' | 'out';

export interface CineKey<T> {
  t: number;
  v: T;
  ease?: Ease;
}

/**
 * Camera pose. `pos` and `look` are [x, heightAboveGround, z]: the renderer adds the terrain height
 * at that point, so authored shots stay on the ground when the map changes.
 */
export interface CamPose {
  pos: [number, number, number];
  look: [number, number, number];
  fov: number;
}

/** One hero key: position, clip from this key on, and an optional facing (radians, sim convention). */
export interface ActorKey {
  t: number;
  x: number;
  z: number;
  clip: CharacterClip;
  yaw?: number;
}

export interface Shot {
  id: string;
  start: number;
  end: number;
}

export type CaptionSpeaker = 'hero' | 'hub' | null;

export interface Caption {
  start: number;
  end: number;
  /** null = neutral narration. */
  speaker: CaptionSpeaker;
  text: string;
}

export interface CodeLine {
  text: string;
  /** 'error' glows red (the line that crashes); 'missing' is the empty line where a check belongs. */
  mark?: 'error' | 'missing';
}

/**
 * A terminal-style insert. 'panel' = title + lines, 'code' = REBOOT Script with marked lines,
 * 'map' = the MERIDIAN network map (city districts, six servers, a travelling message).
 */
export interface UiInsert {
  start: number;
  end: number;
  kind?: 'panel' | 'code' | 'map';
  place?: 'right' | 'center' | 'corner';
  title: string;
  lines?: string[];
  code?: CodeLine[];
  /** Map only: an empty message travels from the broken pump to a server over each window. */
  messages?: { start: number; end: number; server: number }[];
}

export interface TitleCard {
  start: number;
  end: number;
  text: string;
}

export interface CineEvent {
  t: number;
  sfx: Sfx;
}

export interface Cutscene {
  id: string;
  duration: number;
  shots: Shot[];
  camera: CineKey<CamPose>[];
  /** Hour fed to the light rig. */
  clock: CineKey<number>[];
  hero: ActorKey[];
  captions: Caption[];
  inserts: UiInsert[];
  titleCards: TitleCard[];
  /** Black overlay opacity, 0–1. */
  black: CineKey<number>[];
  /** Colour grade amount (0 = gameplay look, 1 = full dusty desaturation). */
  grade: CineKey<number>[];
  events: CineEvent[];
  /** City districts whose lights are on at t = 0; each key switches one district. */
  districtCount: number;
  districts: { t: number; district: number; on: boolean }[];
  /** MERIDIAN servers (all running at t = 0); each key changes one. */
  serverCount: number;
  servers: { t: number; server: number; ok: boolean }[];
  /** The city set is shown before this time, the valley after it. */
  cityUntil: number;
}

export interface CutsceneFrame {
  t: number;
  onCity: boolean;
  districtsOn: boolean[];
  serversOk: boolean[];
  /** The map's travelling message: target server and 0–1 progress, or null when none is moving. */
  message: { server: number; p: number } | null;
  shot: Shot | null;
  camera: CamPose;
  hour: number;
  hero: { x: number; z: number; yaw: number; clip: CharacterClip };
  captions: Caption[];
  inserts: UiInsert[];
  titleCard: TitleCard | null;
  black: number;
  grade: number;
}
