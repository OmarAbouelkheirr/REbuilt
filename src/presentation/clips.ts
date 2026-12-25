/** Real gameplay recordings in public/presentation/videos/<id>.mp4, each with a still <id>.jpg. */
export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface ClipInfo {
  /** The box that matters, in 1920×1080 pixels: the view moves in on it. */
  focus?: Box;
  /** Second at which it moves in. */
  focusAt?: number;
  /** Corner of the small "where are we" picture, when the usual one would hide something. */
  mini?: 'left' | 'right' | 'top';
  /** How much a boring stretch was sped up. Shown on the slide. */
  speed?: number;
  /** The save was prepared for the recording, not earned by a real learner. */
  demo?: boolean;
  /** Played with its sound. */
  sound?: boolean;
  /** Not recorded yet: the slide shows its drawing instead. Delete the flag when the file is there. */
  missing?: boolean;
}

const RAW = {
  'if-problem': { speed: 1.4, focus: { x: 740, y: 330, w: 1170, h: 658 }, focusAt: 10.2 },
  'docs-if': { focus: { x: 716, y: 232, w: 760, h: 428 }, focusAt: 2.4 },
  'if-hub-kid': { focus: { x: 1296, y: 380, w: 620, h: 349 }, focusAt: 5.9 },
  'if-hub-adult': { focus: { x: 1310, y: 456, w: 590, h: 332 }, focusAt: 5.9 },
  'if-explain-kid': { focus: { x: 1313, y: 341, w: 592, h: 333 }, focusAt: 8.7 },
  'if-explain-adult': { focus: { x: 1305, y: 423, w: 608, h: 342 }, focusAt: 8.2 },
  'hub-proactive-if': { speed: 3, focus: { x: 1290, y: 690, w: 620, h: 349 }, focusAt: 12.9, mini: 'top' },
  'if-fix': { speed: 1.6, focus: { x: 740, y: 330, w: 1170, h: 658 }, focusAt: 1.4 },
  'if-code-adult': { speed: 2, focus: { x: 740, y: 330, w: 1170, h: 658 }, focusAt: 1.4 },
  'level-offer': { demo: true, focus: { x: 1040, y: 88, w: 880, h: 495 }, focusAt: 1 },
  'ch1-puzzle': { focus: { x: 470, y: 265, w: 980, h: 551 }, focusAt: 1 },
  'ch2-runaway': { focus: { x: 840, y: 90, w: 1080, h: 608 }, focusAt: 1.2 },
  'ch3-cards-run': { speed: 2.78, focus: { x: 840, y: 90, w: 1080, h: 608 }, focusAt: 1.2 },
  'ch4-building-code': { focus: { x: 840, y: 90, w: 1080, h: 608 }, focusAt: 1.2 },
  'ch5-predict': { focus: { x: 840, y: 90, w: 1080, h: 608 }, focusAt: 1.2 },
  'ch6-list': { focus: { x: 840, y: 160, w: 1080, h: 608 }, focusAt: 1.2 },
  'ch7-error': { focus: { x: 840, y: 175, w: 1080, h: 608 }, focusAt: 1.2 },
  'ch8-radio': { focus: { x: 470, y: 285, w: 980, h: 551 }, focusAt: 1 },
  'ch9-nadia': { focus: { x: 840, y: 90, w: 1080, h: 608 }, focusAt: 1.2 },
  'build-place': {},
  'settlers-talk': { focus: { x: 330, y: 230, w: 800, h: 450 }, focusAt: 0.5, mini: 'right' },
  'ruth-ask': { focus: { x: 1495, y: 86, w: 417, h: 204 } },
  'ruth-ask-adult': { focus: { x: 1495, y: 86, w: 417, h: 204 } },
  'ruth-solve': { focus: { x: 880, y: 440, w: 1030, h: 579 }, focusAt: 9.3 },
  'ruth-result': { focus: { x: 560, y: 200, w: 1280, h: 720 }, focusAt: 1.2, mini: 'right' },
  'rover-drive': {},
  'generator-puzzle': { focus: { x: 583, y: 198, w: 754, h: 675 } },
  'journey-adult': { demo: true, focus: { x: 354, y: 88, w: 1214, h: 683 }, focusAt: 3 },
  'journey-help': { demo: true, focus: { x: 960, y: 520, w: 610, h: 343 }, focusAt: 3 },
  'journey-parent': { demo: true, focus: { x: 354, y: 88, w: 1214, h: 683 }, focusAt: 3 },
  'journey-city': { demo: true, focus: { x: 520, y: 80, w: 880, h: 495 }, focusAt: 5.5 },
  'hub-voice': { missing: true, sound: true },
  'hub-shows': { missing: true },
} satisfies Record<string, ClipInfo>;

export type ClipId = keyof typeof RAW;
export const CLIPS: Record<ClipId, ClipInfo> = RAW;
