/** `?cine`: the trailer's version of the stage (paved streets, traffic, film light and lens). The talk never uses it. */
export const CINE = typeof window !== 'undefined' && new URLSearchParams(window.location.search).has('cine');

/** Values a camera shot may set, next to the ones in `stage`. */
export const cine = {
  /** Where the sun is: compass angle around the valley (0 = behind the Hub, + = right) and height, degrees. */
  sunAzimuth: -40,
  sunHeight: 14,
  /** Lens: distance in focus (metres) and how fast it blurs away from it. */
  focus: 60,
  blur: 0,
  exposure: 1,
  /** How strongly the sun itself blinds the lens (1 = full). The light it throws on the valley does not change. */
  glare: 1,
};
