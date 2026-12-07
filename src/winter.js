// December, for the season: the ground round each plaza (the meeting camps, hubs.js) — where everyone starts out —
// lies under snow, a little way out from its fire, with a soft, wandering edge. Beyond, the land keeps its own season.
//
// The ground, grass and trees ask winterAt (world.js); seasons.js dresses it: a Christmas tree with presents by each
// plaza's fire, a snowman or two, snow falling.
import { SEASON } from './world.js';
import { vnoise, sstep } from './noise.js';
import { meetingCamps } from './hubs.js';

export const WINTER_R = 120, WINTER_EDGE = 70; // m: all snow out to WINTER_R from a plaza's fire, none past + EDGE
const REACH = WINTER_R + WINTER_EDGE + 30;

/** the snowy plazas: [{ x, z }] */
export const winterSpots = () => meetingCamps();
/** the middle of the plazas, for laying things out around them */
export function winterZone() {
  const hubs = meetingCamps();
  if (!hubs.length) return { x: 0, z: 0, r: 0 };
  const x = hubs.reduce((s, h) => s + h.x, 0) / hubs.length, z = hubs.reduce((s, h) => s + h.z, 0) / hubs.length;
  return { x, z, r: Math.max(...hubs.map((h) => Math.hypot(h.x - x, h.z - z))) };
}
/** 0..1: how wintry it is here */
export function decemberAt(x, z) {
  let k = 0;
  for (const h of meetingCamps()) {
    const dx = x - h.x, dz = z - h.z;
    if (dx * dx + dz * dz > REACH * REACH) continue;
    const d = Math.sqrt(dx * dx + dz * dz) + vnoise(x * 0.012 + 3, z * 0.012 - 8) * 28; // a wandering edge, not a circle
    k = Math.max(k, 1 - sstep(WINTER_R, WINTER_R + WINTER_EDGE, d));
  }
  return k;
}
/** is (x, z) within r of any snowy plaza's edge? */
export const nearWinter = (x, z, r = 0) => meetingCamps().some((h) => Math.hypot(x - h.x, z - h.z) < REACH + r);

SEASON.winter = decemberAt;
