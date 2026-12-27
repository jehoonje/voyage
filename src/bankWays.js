// Ways up out of the gorges by the starting plazas. The rivers there have cut themselves twenty metres and more into the
// ground, with walls too steep to climb: whoever walked off the edge swam on and on between them looking for a way out (a
// minute and a half of it, south-east of the plaza at (197, 556)). At each of these places the plaza's side of the gorge
// has slumped into a short side valley instead: a trodden path up its floor from the water's edge (or from the floor of the
// dry gorge by the plaza at (-484, -271)) to the ground above, its sides rock below and turf above. They were laid out by a
// scan of every edge one can walk off near the plazas (tools/bank-ways-test.mjs walks them all, and measures how
// long it takes to be back up from under every such edge).
//
// Pure functions of (x, z), the same for every player; nothing outside these few valleys changes.
import { vnoise, clamp, sstep } from './noise.js';

/** [x, z at the foot, dx, dz (the way up, unit), length (m), the floor's height at the foot, how far its middle bows aside (m),
 *  and for the broad, gentle ones: the rise of the floor, half its width (m)] */
export const BANK_WAYS = [
  // the river south of the plaza at (197, 556)
  [22, 630, -0.197, -0.98, 45, -0.9, 4],
  [114, 654, 0.722, -0.692, 45, -0.9, -4],
  [183, 661, 0.888, -0.46, 32, -0.9, 3],
  [236, 732, 0.415, -0.91, 29, -0.9, -3],
  [273, 797, 0.999, 0.051, 40, -0.9, 4],
  // the dry gorge just north of the plaza at (-484, -271)
  [-432, -309, -0.687, 0.726, 22, 5.2, 2],
  [-549, -260, 0.162, 0.987, 22, 2.9, -2],
  [-599, -236, 0.464, 0.886, 23, 3.8, 2],
  [-684, -293, 0.263, 0.965, 40, 6.7, -4],
  // the river south-west of the plaza at (478, -403)
  [316, -385, 0.985, 0.174, 40, -0.9, 3], // (the round pool west of it: its old way out leads off to the far side)
  [300, -225, -0.495, -0.869, 29, -0.9, 3],
  // the shore north and the river south-east of the plaza at (-354, 428)
  [-441, 187, -0.473, 0.881, 28, 1.4, 3],
  [-174, 618, -0.265, -0.964, 35, -0.2, -3],
  // broad slopes one walks down and up without a thought, close by the bridges (plazaCrossings.js), on both sides
  [-487, -309, 0.8, 0.6, 37, 4.6, 2.5, 0.35, 4.5],      // right before the plaza at (-484, -271), down into the dry gorge
  [-566, -256, -0.91, -0.415, 49, 2.6, 2, 0.47, 3.2], // and up the far side, to the mine and the treehouse
  [42, 652, -0.75, 0.661, 53, -0.9, 4, 0.43, 3.6],     // the far bank of the river south of the plaza at (197, 556)
  [298, -213, 0.1, 0.995, 43, -0.9, 3, 0.45, 3.6],      // the far bank of the gorge south-west of the plaza at (478, -403)
];
const FAN = 0.7; // how steeply the fan of slumped earth at its foot falls away to its sides
export const GRADE = 0.5, HALF = 3; // rise of the floor; half its width
const MOUTH = 2.4, WALL = 1.25, SOFT = 1.6; // m: how much wider it is at the foot; rise of its sides; how far its rims are rounded
const REACH = 34; // m: how far to the side (and past either end) one of them can matter
const TRAIL = 1.5; // m: half the trodden path's width

const BOX = BANK_WAYS.reduce((b, [x, z, , , L]) => [Math.min(b[0], x - L - REACH), Math.max(b[1], x + L + REACH), Math.min(b[2], z - L - REACH), Math.max(b[3], z + L + REACH)], [Infinity, -Infinity, Infinity, -Infinity]);

/** the ground h at (x, z) with the ways cut into it → out.h, and out.way: 0..1 the trodden path along a way's floor */
export function bankWays(x, z, h, out) {
  out.h = h; out.way = 0;
  if (x < BOX[0] || x > BOX[1] || z < BOX[2] || z > BOX[3]) return;
  for (let i = 0; i < BANK_WAYS.length; i++) {
    const w = BANK_WAYS[i], L = w[4], G = w[7] || GRADE, half = w[8] || HALF, ox = x - w[0], oz = z - w[1];
    if (Math.abs(ox) > L + REACH || Math.abs(oz) > L + REACH) continue;
    const s = ox * w[2] + oz * w[3];
    if (s < -12 || s > L + 14) continue;
    const u = clamp(s / L, 0, 1), t = oz * w[2] - ox * w[3] - w[6] * 4 * u * (1 - u); // (bowed: no ruler-straight trench)
    const ad = Math.abs(t); if (ad > REACH) continue;
    // the floor: up from the water at a walk's pace, a little uneven; past its foot level, and closed off toward the far bank
    const rough = vnoise(x * 0.21 + 5, z * 0.21 - 2) * 0.22, floor = w[5] + G * Math.max(0, s) + rough;
    const past = Math.max(0, -1.5 - s), side = ad - half - MOUTH * (1 - sstep(0, L * 0.6, s)) - vnoise(x * 0.11 - 7, z * 0.11 + 3) * 1.1;
    const d = Math.max(side, 0), wall = Math.sqrt(d * d + 2.2) - 1.483 + past * 4;
    const cut = floor + wall * (WALL + vnoise(x * 0.07 + 11, z * 0.07 + 4) * 0.3);
    // the lower of the two, their meeting rounded (not down at the water: the river's bed stays as it is)
    const k = SOFT * sstep(-0.9, 1.5, h), g = k > 0.01 ? Math.max(0, k - Math.abs(out.h - cut)) : 0;
    const was = out.h;
    out.h = Math.min(out.h, cut) - (g ? (g * g) / (4 * k) : 0);
    // what slumped lies at the foot in a fan, running on down under the water: no step up out of the river
    out.h = Math.max(out.h, w[5] + G * Math.min(s, L * 0.5) + rough - Math.max(0, ad - half - 1) * FAN);
    // the path: from the foot to a little way out over the ground above, frayed at its edges
    if (ad < TRAIL + 2) out.way = Math.max(out.way, (1 - sstep(TRAIL - 0.5, TRAIL + 0.9, ad + vnoise(x * 0.5, z * 0.5) * 0.6)) * sstep(-2, 1, s) * (1 - sstep(L + 2, L + 11, s)) * sstep(-0.6, 0, was));
  }
}

/** how far (m) to the side of the nearest way's floor middle (x, z) is, or 99 off them all */
export function wayAside(x, z) {
  let d = 99;
  if (x < BOX[0] || x > BOX[1] || z < BOX[2] || z > BOX[3]) return d;
  for (const w of BANK_WAYS) {
    const L = w[4], ox = x - w[0], oz = z - w[1], s = ox * w[2] + oz * w[3];
    if (s < -5 || s > L + 8) continue;
    const u = clamp(s / L, 0, 1);
    d = Math.min(d, Math.max(0, Math.abs(oz * w[2] - ox * w[3] - w[6] * 4 * u * (1 - u)) - (w[8] || HALF) + HALF));
  }
  return d;
}
/** is (x, z) within pad (m) of a way's floor? (nothing big grows or lies there: chunks.js) */
export const onBankWay = (x, z, pad = 1.5) => wayAside(x, z) < HALF + pad;
