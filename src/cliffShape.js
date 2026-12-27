// The land's cliffs and steep banks, broken up: where the ground is steep, its face is pushed out and drawn in
// sideways (never up or down) — ridged knobs, beds of rock jutting out as ledges with hollows under them, upright
// joints cut in — so a cliff's edge and face are ragged rock, not a smooth fall of ground with a picture on it.
//
// Only what you see moves: the ground's height (world.js sample) is not changed, so walking, building, the 1.1.1
// apps and the homes stand on the same ground as ever. It is sideways, on steep ground only (from ~35°, fully from
// ~52°), little on what one might still climb; a few metres at most. The same for everyone (a function of the place alone).
import { hash2 } from './noise.js';
import { wonderClear } from './wonders.js';
import { pitFade, sample } from './world.js';
import { wayAside } from './bankWays.js';
import { crossingAside } from './plazaCrossings.js';

const sst = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const h3 = (i, j, k) => hash2(i * 7 + k * 131, j * 13 - k * 71);
function n3(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z);
  let fx = x - i, fy = y - j, fz = z - k;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const l = (a, b, t) => a + (b - a) * t;
  const a = l(l(h3(i, j, k), h3(i + 1, j, k), fx), l(h3(i, j + 1, k), h3(i + 1, j + 1, k), fx), fy);
  const b = l(l(h3(i, j, k + 1), h3(i + 1, j, k + 1), fx), l(h3(i, j + 1, k + 1), h3(i + 1, j + 1, k + 1), fx), fy);
  return l(a, b, fz) * 2 - 1;
}
function ridged(x, y, z) {
  let s = 0, a = 0.5, n = 0;
  for (let o = 0; o < 3; o++) { const r = 1 - Math.abs(n3(x, y, z)); s += a * r * r; n += a; a *= 0.5; x = x * 2.07 + 3.1; y *= 2.07; z = z * 2.07 - 1.7; }
  return s / n;
}

/** how steep (0..1) ground of this slope (rise over run) counts as a face to break up */
export const steepness = (slope) => sst(0.7, 1.3, slope);
export const PUSH_MAX = 3.6; // m: the most a face is pushed out or drawn in

/** slope (rise over run) from which nothing grows or lies (chunks.js): a little under where the faces start to move */
export const CLIFF_FLORA = 0.62;
/**
 * Is (x, z) on a cliff's face (h: its ground height, if known)? There the face is pushed out and drawn in, so a rock,
 * a cactus or a tree set on the ground's height would hang off it or sink into it: none are put there.
 */
export function onCliff(x, z, h = sample(x, z).h) {
  if (h < 1.5) return false; // (the shore: never pushed)
  const e = 1.5, gx = (sample(x + e, z).h - sample(x - e, z).h) / (2 * e), gz = (sample(x, z + e).h - sample(x, z - e).h) / (2 * e);
  return Math.hypot(gx, gz) > CLIFF_FLORA;
}

/**
 * How far (m, + out into the open air, − into the rock) the face at (x, y, z) is pushed, sideways along the slope's
 * fall; st: its steepness (steepness()). 0 off steep ground, on the shore and in the water, round the great falls
 * (their own shaped cliffs) and by the pit mines' ramps.
 */
export function cliffPush(x, y, z, st) {
  if (st <= 0 || y < 1.5) return 0;
  const keep = (1 - sst(0, 0.1, wonderClear(x, z))) * (1 - pitFade(x, z)) * sst(3.5, 8, wayAside(x, z)) * sst(0.5, 4, crossingAside(x, z)); // (faded out, not cut: no tears; and no rock pushed out over a way up: bankWays.js)
  if (keep <= 0) return 0;
  const shore = sst(1.5, 4, y) * keep;
  // ridged knobs and ribs (a few metres across)
  const r = ridged(x * 0.1, y * 0.13, z * 0.1) * 0.65 + ridged(x * 0.22 + 7, y * 0.28, z * 0.22) * 0.35;
  // beds of rock: every 2.6–4.4 m up (the spacing wandering from place to place), jutting out, hollowed under
  const sp = 2.6 + 1.8 * (n3(x * 0.03, 5.3, z * 0.03) * 0.5 + 0.5);
  const q = (y + n3(x * 0.08, 0.7, z * 0.08) * 2.5 + n3(x * 0.25, 1.9, z * 0.25) * 0.8 + 1000) / sp, bed = q - Math.floor(q);
  const ledge = sst(0, 0.2, bed) * (1 - sst(0.6, 1, bed)) * (n3(x * 0.12, y * 0.3, z * 0.12) * 0.5 + 0.5);
  // upright joints: narrow clefts running down the face
  const joint = 1 - sst(0, 0.16, Math.abs(n3(x * 0.22, y * 0.035, z * 0.22)));
  const f = n3(x * 0.6, y * 0.6, z * 0.6) * 0.5 + n3(x * 1.2 + 4, y * 1.2, z * 1.2) * 0.25;
  const d = (r * 3.6 + ledge * 0.6 + f * 0.9 - joint * 1.6 - 1.7);
  return Math.max(-PUSH_MAX, Math.min(PUSH_MAX, d)) * st * Math.sqrt(st) * shore; // (gentler slopes, where one might still climb, barely moved)
}
