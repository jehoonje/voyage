// December: the land around the plazas (the meeting camps, hubs.js) — where everyone starts out — lies under snow.
// One wide winter, taking in every plaza and the ground between them, with a soft, wandering edge; beyond it the
// land keeps its own season (and the autumn walks, walks.js, stay outside it).
//
// The ground, grass and trees ask winterAt (world.js); seasons.js dresses it: a Christmas tree with presents by each
// plaza's fire, snowmen and snowy boulders here and there, snow falling, frosted tufts poking through.
import { SEASON } from './world.js';
import { vnoise, sstep } from './noise.js';
import { meetingCamps } from './hubs.js';

export const WINTER_EDGE = 220; // m: the snow thins out over this
let zone = null;
/** the winter: its middle and its radius (all snow inside r, none past r + WINTER_EDGE) */
export function winterZone() {
  if (zone) return zone;
  const hubs = meetingCamps();
  if (!hubs.length) return (zone = { x: 0, z: 0, r: 0 });
  const x = hubs.reduce((s, h) => s + h.x, 0) / hubs.length, z = hubs.reduce((s, h) => s + h.z, 0) / hubs.length;
  const far = Math.max(...hubs.map((h) => Math.hypot(h.x - x, h.z - z)));
  return (zone = { x, z, r: far + 260 });
}
/** 0..1: how wintry it is here */
export function decemberAt(x, z) {
  const Z = winterZone();
  if (!Z.r) return 0;
  const dx = x - Z.x, dz = z - Z.z, d2 = dx * dx + dz * dz, outer = Z.r + WINTER_EDGE + 90;
  if (d2 > outer * outer) return 0;
  const d = Math.sqrt(d2) + vnoise(x * 0.004 + 3, z * 0.004 - 8) * 75; // a wandering edge, not a circle
  return 1 - sstep(Z.r, Z.r + WINTER_EDGE, d);
}

SEASON.winter = decemberAt;
