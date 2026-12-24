// Where the open meadow's grass stands (초원 풀이 서 있는 땅). grass.js plants it by these rules; the ground under it
// (chunks.js, terrainMaterial.js) is coloured by them: shaded and littered with old leaves close by, where it shows
// only between the blades, and out where the grass thins away, the colour a field of it has from afar.
import { sstep } from './noise.js';
import { weights, autumnAt, winterAt } from './world.js';
import { wonderClear } from './wonders.js';
import { campsNear } from './hubs.js';
import { museumClear } from './museum.js';
import { treasureClear } from './treasureSpots.js';

/* a meeting camp's clearing: trampled flat around its fire (short tufts at the edge, bare in the middle) */
export function trampled(x, z) {
  if (museumClear(x, z)) return 0; // (the museum's ground: no grass through its floor: museum.js)
  if (treasureClear(x, z)) return 0;
  // (the four camps and the ones every 10 km: hubs.js)
  for (const c of campsNear(x, z, 11)) { const d = (c.x - x) ** 2 + (c.z - z) ** 2; if (d < 100) return d < 30 ? 0 : 0.35; }
  return 1;
}

/** 0..1: how thick the meadow's grass stands at (x, z), of a sample s; grass: the ground's own grass weight (splat) */
export function standing(s, x, z, grass) {
  if (grass < 0.5 || s.h < 0.6 || s.bloom > 0.3) return 0;
  const [d, w, f] = weights(s);
  const open = (1 - sstep(0.2, 0.75, f)) * (1 - sstep(0, 0.4, d)) * (1 - sstep(0.2, 0.5, w)) * (1 - sstep(33, 37, s.lift ? s.h - s.lift : s.h));
  if (open < 0.02) return 0;
  return open * sstep(0.5, 1, grass) * (1 - autumnAt(x, z)) * (1 - winterAt(x, z)) * Math.max(0, 1 - 1.3 * wonderClear(x, z)) * trampled(x, z);
}
