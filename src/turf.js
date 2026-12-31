// Where the grass stands (풀이 서 있는 땅). grass.js plants it by these rules; the ground under it
// (chunks.js, terrainMaterial.js) is coloured by them: shaded and littered with old leaves close by, where it shows
// only between the blades, and out where the grass thins away, the colour a field of it has from afar.
import { sstep, vnoise } from './noise.js';
import { weights, autumnAt, winterAt, pathAt, litterAt } from './world.js';
import { wonderClear } from './wonders.js';
import { campsNear } from './hubs.js';
import { museumClear } from './museum.js';
import { treasureClear } from './treasureSpots.js';
import { bridgeClear } from './bridgeSites.js';
import { underHouse } from './homeGround.js';

/* a meeting camp's clearing: trampled flat around its fire (short tufts at the edge, bare in the middle) */
export function trampled(x, z) {
  if (museumClear(x, z)) return 0; // (the museum's ground: no grass through its floor: museum.js)
  if (treasureClear(x, z)) return 0;
  if (bridgeClear(x, z) > 1) return 0; // (a rope bridge's ramps, and where its planks hang low)
  if (underHouse(x, z)) return 0; // (nor through a house's: homeGround.js)
  // (the four camps and the ones every 10 km: hubs.js)
  for (const c of campsNear(x, z, 11)) { const d = (c.x - x) ** 2 + (c.z - z) ** 2; if (d < 100) return d < 30 ? 0 : 0.35; }
  return 1;
}

/** where the jungle's ferns grow thick (0..1): their drifts, where the grass gives way to them */
export const fernDrift = (x, z, salt = 0) => sstep(0.45, 0.75, vnoise(x * 0.05 + 3 + salt, z * 0.05 - 9) * 0.5 + 0.5);

/** 0..1: how thick the grass stands at (x, z), of a sample s; grass: the ground's own grass weight (splat). Under trees
 *  less than in the open: a wood's floor has its own shade. */
export function standing(s, x, z, grass) {
  if (grass < 0.3 || s.h < 0.6 || s.bloom > 0.3 || s.swamp > 0.2 || s.marsh > 0.2) return 0;
  const [d, w, f] = weights(s), a = autumnAt(x, z), lh = s.lift ? s.h - s.lift : s.h;
  const thick = (1 - sstep(0, 0.4, d)) * (1 - 0.4 * Math.max(sstep(0.2, 0.75, f), sstep(0.2, 0.6, w))) * (1 - 0.6 * sstep(33, 38, lh) * (1 - (s.lea || 0))) * sstep(0.3, 1, grass);
  if (thick < 0.02) return 0;
  const turned = a ? a * Math.max(0, 1 - 1.2 * pathAt(x, z)) * (1 - 0.9 * litterAt(x, z)) : 0; // (the straw of autumn: not on a walk's path, nor under the maples' leaves)
  const ferns = w > 0.3 ? 1 - 0.8 * sstep(0.3, 0.5, w) * Math.max(fernDrift(x, z), fernDrift(x, z, 37)) : 1; // (the jungle's ferns have their own ground)
  return thick * ferns * ((1 - a) * Math.max(0, 1 - 1.3 * wonderClear(x, z)) + turned) * (1 - winterAt(x, z)) * trampled(x, z); // (the straw grows right up to a sky lens' bed: grass.js)
}
