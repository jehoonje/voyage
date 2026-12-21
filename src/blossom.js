// The blossom hills (벚꽃 동산): some 22 km west of the plazas, a stretch of country about 5 km across where it is
// always spring — soft rolling green hills and lake shores under cherry trees in bloom (three shades of pink) and the
// odd redbud, azalea and spirea in flower round the groves, and the ground between them a meadow of wildflowers
// (cosmos, poppies, cornflowers, daisies, lupines, pink muhly) in drifts, petals fallen pink under every tree. A
// cherry avenue (벚꽃길) runs right across it. The sky there is always fair, and it sounds of the open meadow.
//
// Pure functions of (x, z) like the rest of the land (world.js sample asks here for every point), the same for
// everyone, nothing worked out at start. No three.js here, so the tests can ask it anything. Its plants are laid out
// by wonderFloraPlan.js (planBlossomCell) and drawn by wonderFlora.js; the falling petals, the fair sky and its name
// on the map: blossomView.js.
import { vnoise, sstep, hash2 } from './noise.js';

/** where it lies (found by a scan of the land 20–25 km out for wide gentle ground: tools/blossom-test.mjs keeps the
 *  ground there good), its radius and the width of its edge back to the land's own season */
export const BLOSSOM = { x: -22380, z: -2350, r: 2500, edge: 450 };
const OUT = BLOSSOM.r + BLOSSOM.edge + 420; // nothing of it reaches past this (the edge wanders ±400 m)

/** 0..1: how much of the blossom hills lies here (1 well inside; a ragged edge, no circle) */
export function blossomField(x, z) {
  const dx = x - BLOSSOM.x, dz = z - BLOSSOM.z;
  if (dx * dx + dz * dz > OUT * OUT) return 0;
  const d = Math.sqrt(dx * dx + dz * dz) + vnoise(x * 0.0012 + 3, z * 0.0012 - 7) * 300 + vnoise(x * 0.005 - 1, z * 0.005 + 4) * 60;
  return 1 - sstep(BLOSSOM.r - 150, BLOSSOM.r + BLOSSOM.edge, d);
}
/** 0..1: on or close to the blossom hills (out to ~700 m past its edge): its fair sky */
export function blossomNear(x, z) {
  const d = Math.hypot(x - BLOSSOM.x, z - BLOSSOM.z);
  return 1 - sstep(BLOSSOM.r + 200, BLOSSOM.r + BLOSSOM.edge + 700, d);
}

/** Shape the land here (world.js, before the rivers and the everyday unevenness): f its weight (blossomField).
 *  The low wet ground is lifted a little into dry green banks (the swamps keep out: swamp.js), and low swells roll
 *  across the land, so it lies in soft hills — the lakes and the rivers stay as they are. */
export function shapeBlossom(x, z, h, f) {
  if (f <= 0) return h;
  // low ground: raised to firm banks a couple of metres above the water (the water itself, below -1.2, left alone)
  h += f * 2.4 * sstep(-1.2, 1.0, h) * (1 - sstep(3, 9, h));
  // rolling hills, some 200–300 m across, up to ~7 m: on land only, fading out up on the high ground
  const swell = vnoise(x * 0.0042 + 5, z * 0.0042 - 2) * 0.5 + 0.5 + vnoise(x * 0.011 - 3, z * 0.011 + 8) * 0.18;
  h += f * swell * 7 * sstep(1.5, 6, h) * (1 - sstep(26, 40, h));
  return h;
}

/* --------------------------------------------------------------------------- the cherry avenue (벚꽃길) */

/** The avenue: a gently winding packed-earth path right across the hills between two rows of cherries, azalea and
 *  spirea hedged along it. Along its own line: u (m, along A_DIR from A_MID), the path's middle off the line at u. */
export const AVENUE = { x: -23130, z: -1600, dir: 1.745, len: 2400, w: 1.3 }; // (its line: found by a scan for dry, gentle ground the whole way)
const AC = Math.cos(AVENUE.dir), AS = Math.sin(AVENUE.dir);
/** the path's sideways wander at u (m) */
export const avenueBend = (u) => 55 * Math.sin(u / 240) + 18 * Math.sin(u / 83 + 1.3);
const bendSlope = (u) => (55 / 240) * Math.cos(u / 240) + (18 / 83) * Math.cos(u / 83 + 1.3);
/** (u, v) of a point in the avenue's frame: u along it, v across it from its middle (m) */
export function avenueUV(x, z) {
  const dx = x - AVENUE.x, dz = z - AVENUE.z;
  const u = dx * AC + dz * AS, t = -dx * AS + dz * AC;
  return [u, t - avenueBend(u)];
}
/** world (x, z) of the avenue at u, v across */
export function avenueAt(u, v = 0) {
  const t = avenueBend(u) + v * Math.sqrt(1 + bendSlope(u) ** 2);
  return [AVENUE.x + u * AC - t * AS, AVENUE.z + u * AS + t * AC];
}
/** m from the path's middle (about: across its bends), Infinity off its ends */
export function avenueDist(x, z) {
  const [u, v] = avenueUV(x, z);
  if (Math.abs(u) > AVENUE.len / 2) return Infinity;
  return Math.abs(v) / Math.sqrt(1 + bendSlope(u) ** 2);
}
/** 0..1: on the avenue's path (packed earth) */
export function avenuePath(x, z) {
  const d = avenueDist(x, z);
  return d > AVENUE.w + 1 ? 0 : 1 - sstep(AVENUE.w - 0.3, AVENUE.w + 0.9, d);
}
/** the avenue's two rows: a cherry every AVE_STEP m along it, this far out each side (m) */
export const AVE_STEP = 9, AVE_ROW = 6.2;

/* ------------------------------------------------------------------------------ the groves and the meadow */

/** the cherry trees out in the hills: one chance per TREE_CELL square, thick in the groves, here and there in the
 *  open meadow, none on the avenue's path or right by it (its own rows are there) */
export const TREE_CELL = 15;
/** 0..1: how much of a grove this is (soft noise) */
export const groveAt = (x, z) => sstep(0.05, 0.4, vnoise(x * 0.006 + 11, z * 0.006 - 4) + vnoise(x * 0.02 - 6, z * 0.02 + 2) * 0.25);
/** the tree of cell (i, j), before the ground has its say: { x, z, k (0..1 which kind), s (0..1 size) } or null */
export function blossomTree(i, j) {
  const x = (i + 0.15 + hash2(i * 7 + 3, j * 5 - 1) * 0.7) * TREE_CELL, z = (j + 0.15 + hash2(i * 3 - 8, j * 11 + 2) * 0.7) * TREE_CELL;
  const f = blossomField(x, z);
  if (f < 0.35) return null;
  const p = (0.11 + 0.68 * groveAt(x, z)) * sstep(0.35, 0.7, f);
  if (hash2(i * 13 + 5, j * 17 - 9) >= p) return null;
  if (avenueDist(x, z) < AVE_ROW + 4) return null;
  return { x, z, k: hash2(i * 19 - 4, j * 23 + 7), s: hash2(i * 29 + 1, j * 31 - 3) };
}
/** 0..1: petals fallen on the ground here (under the hills' trees and along the avenue), by the trees' places alone */
export function petalsAt(x, z) {
  const i0 = Math.floor(x / TREE_CELL), j0 = Math.floor(z / TREE_CELL);
  let best = 0;
  for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++) {
    const t = blossomTree(i, j);
    if (!t) continue;
    const d = Math.hypot(t.x - x, t.z - z);
    best = Math.max(best, 1 - sstep(2.2, 5.5 + t.s * 1.5, d));
  }
  const ad = avenueDist(x, z);
  if (ad < AVE_ROW + 6) best = Math.max(best, 0.75 * (1 - sstep(AVE_ROW + 1, AVE_ROW + 6, ad)), avenuePath(x, z) * 0.5);
  return best * (0.75 + 0.25 * (vnoise(x * 0.4, z * 0.4) * 0.5 + 0.5));
}

/** the wildflowers: which colour of drift holds sway here (0..1 each, for the ground's tint and the plants) */
export function flowerDrifts(x, z) {
  return [
    sstep(0.1, 0.45, vnoise(x * 0.016 + 2, z * 0.016 - 5)), // pink: cosmos, pink muhly
    sstep(0.1, 0.45, vnoise(x * 0.019 - 7, z * 0.019 + 3)), // white: daisies
    sstep(0.15, 0.5, vnoise(x * 0.014 + 9, z * 0.014 + 1)), // blue and violet: cornflowers, lupines
    sstep(0.2, 0.55, vnoise(x * 0.017 - 3, z * 0.017 - 9)), // red and gold: poppies
  ];
}
/** 0..1: how thick the wildflowers grow here (open meadow most; thinner in the groves' shade) */
export function flowerThick(x, z) {
  return (0.5 + 0.5 * sstep(-0.1, 0.4, vnoise(x * 0.01 - 4, z * 0.01 + 6))) * (1 - 0.5 * groveAt(x, z));
}

/** the name of the ground here (progress.js, the HUD), or null */
export const blossomPlace = (x, z) => (blossomField(x, z) > 0.55 ? (avenueDist(x, z) < 14 ? 'Cherry blossom avenue' : 'Cherry blossom hills') : null);
