// December's snowfall: over the plazas only (the meeting camps, hubs.js), and twenty hours a day — it stops for four
// hours in the afternoon (Korean time), easing off and coming back over a quarter of an hour.
import { meetingCamps } from './hubs.js';
import { winterZone } from './winter.js';

export const SNOW_IN = 75, SNOW_OUT = 105;  // m from a plaza's fire: snowing all in to SNOW_IN, none past SNOW_OUT
export const DRY_FROM = 13, DRY_TO = 17;    // h (KST): the four hours a day it doesn't snow
const RAMP = 0.25;                          // h: easing off, and coming back
const KST = 9 * 3600e3;

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** 0..1: how hard it is snowing, by the time of day (ms since 1970) */
export function snowfallAt(now) {
  const h = (((now + KST) % 86400e3) + 86400e3) % 86400e3 / 3600e3;
  // 1 outside the dry hours; easing down across DRY_FROM, back up across DRY_TO (a quarter of an hour each)
  return Math.max(1 - smooth(DRY_FROM - RAMP / 2, DRY_FROM + RAMP / 2, h), smooth(DRY_TO - RAMP / 2, DRY_TO + RAMP / 2, h));
}
/** 0..1: how near the plazas (x, z) is, for the snowfall */
export function plazaNear(x, z) {
  let k = 0;
  for (const p of meetingCamps()) k = Math.max(k, 1 - smooth(SNOW_IN, SNOW_OUT, Math.hypot(x - p.x, z - p.z)));
  return k;
}
/** 0..1: the snow falling at (x, z) now (none at all outside December) */
export const plazaSnowAt = (x, z, now) => (winterZone().r ? plazaNear(x, z) * snowfallAt(now) : 0);
