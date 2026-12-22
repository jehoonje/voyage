// The blossom hills (벚꽃 동산): some 22 km west of the plazas, a stretch of country about 5 km across where it is
// always spring — soft rolling green hills, lake shores and small ponds under trees in bloom, and the ground between
// them a meadow of wildflowers, petals fallen pink under every tree. Everything grows as things do: each kind keeps
// to its own ground and stands in its own groves and clumps, mixing only at their edges —
//   · trees: cherries in three pinks (each grove mostly one shade), peach and almond orchards-gone-wild, redbuds,
//     Tibetan cherries with their red bark, and here and there an old cherry standing alone in the open meadow;
//   · shrubs: azalea and spirea in clumps round the groves' edges and along the banks;
//   · flowers: sun-lovers in the open (cosmos, poppies, cornflowers, lupines, coneflowers, pink muhly), the dry
//     slopes' own (yarrow, California poppies, black-eyed Susans, gazanias), bluebells in the groves' shade, and yellow
//     iris and marsh marigolds round the water, white lilies out on the ponds.
// A cherry avenue (벚꽃길) runs right across it and narrow footpaths (오솔길) wander through. The sky there is always
// fair, and it sounds of the open meadow.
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
  // (the ponds are cut later, into the finished ground: carvePonds)
  // low ground: raised to firm banks a couple of metres above the water (the water itself, below -1.2, left alone)
  h += f * 2.4 * sstep(-1.2, 1.0, h) * (1 - sstep(3, 9, h));
  // rolling hills, some 200–300 m across, up to ~7 m: on land only, fading out up on the high ground
  const swell = vnoise(x * 0.0042 + 5, z * 0.0042 - 2) * 0.5 + 0.5 + vnoise(x * 0.011 - 3, z * 0.011 + 8) * 0.18;
  h += f * swell * 7 * sstep(1.5, 6, h) * (1 - sstep(26, 40, h));
  return h;
}

/* ------------------------------------------------------------- the cherry avenue (벚꽃길) and the footpaths (오솔길) */

/** A way across the hills: from its middle (x, z) along dir (radians), len long, winding off that line by its bend
 *  (two waves: a1 m every ~l1·2π m, a2 every ~l2·2π), w: half the path's width. Along it: u (m from its middle),
 *  v (m across its line, from the path's middle). Their lines were found by a scan for dry, gentle ground. */
function way(x, z, dir, len, w, a1, l1, a2, l2, ph = 0) {
  return { x, z, dir, len, w, c: Math.cos(dir), s: Math.sin(dir), bend: (u) => a1 * Math.sin(u / l1 + ph) + a2 * Math.sin(u / l2 + 1.3 + ph), slope: (u) => (a1 / l1) * Math.cos(u / l1 + ph) + (a2 / l2) * Math.cos(u / l2 + 1.3 + ph) };
}
/** the avenue: a gently winding packed-earth path between two rows of cherries, azalea and spirea hedging it */
export const AVENUE = way(-23130, -1600, 1.745, 2400, 1.3, 55, 240, 18, 83);
/** the footpaths: narrow, winding trails through the groves and the meadows */
export const TRAILS = [
  way(-23370, -3730, 0.524, 900, 0.7, 28, 120, 8, 37, 0.7), way(-23370, -1130, 2.618, 900, 0.7, 28, 120, 8, 37, 0.7),
  way(-22850, -2950, 1.309, 900, 0.7, 28, 120, 8, 37, 0.7), way(-22850, -1650, 2.094, 900, 0.7, 28, 120, 8, 37, 0.7),
  way(-22720, -1000, 0.262, 900, 0.7, 28, 120, 8, 37, 0.7), way(-22590, -4120, 2.88, 900, 0.7, 28, 120, 8, 37, 0.7),
  way(-22070, -2690, 0.262, 900, 0.7, 28, 120, 8, 37, 0.7),
];
/** (u, v) of a point in a way's frame */
export function wayUV(W, x, z) {
  const dx = x - W.x, dz = z - W.z;
  const u = dx * W.c + dz * W.s, t = -dx * W.s + dz * W.c;
  return [u, t - W.bend(u)];
}
/** world (x, z) of a way at u, v across */
export function wayAt(W, u, v = 0) {
  const t = W.bend(u) + v * Math.sqrt(1 + W.slope(u) ** 2);
  return [W.x + u * W.c - t * W.s, W.z + u * W.s + t * W.c];
}
/** m from a way's middle (about, across its bends); Infinity off its ends (and its ends taper into the grass) */
export function wayDist(W, x, z) {
  const dx = x - W.x, dz = z - W.z;
  if (dx * dx + dz * dz > (W.len / 2 + 120) ** 2) return Infinity;
  const [u, v] = wayUV(W, x, z);
  if (Math.abs(u) > W.len / 2) return Infinity;
  return Math.abs(v) / Math.sqrt(1 + W.slope(u) ** 2) + sstep(W.len / 2 - 40, W.len / 2, Math.abs(u)) * W.w * 2;
}
const pathOf = (W, d) => (d > W.w + 1 ? 0 : 1 - sstep(W.w - 0.3, W.w + 0.8, d));
export const avenueUV = (x, z) => wayUV(AVENUE, x, z);
export const avenueAt = (u, v = 0) => wayAt(AVENUE, u, v);
export const avenueDist = (x, z) => wayDist(AVENUE, x, z);
/** 0..1: on the avenue's path (packed earth) */
export const avenuePath = (x, z) => pathOf(AVENUE, avenueDist(x, z));
/** m to the nearest footpath's middle */
export function trailDist(x, z) {
  let d = Infinity;
  for (const T of TRAILS) d = Math.min(d, wayDist(T, x, z));
  return d;
}
/** 0..1: on a path here, the avenue's or a footpath's (packed earth, trodden bare) */
export function pathHere(x, z) {
  let p = avenuePath(x, z);
  for (const T of TRAILS) if (p < 1) p = Math.max(p, pathOf(T, wayDist(T, x, z)));
  return p;
}
/** the avenue's two rows: a cherry every AVE_STEP m along it, this far out each side (m) */
export const AVE_STEP = 9, AVE_ROW = 6.2;

/* ------------------------------------------------------------------------------------------------- the ponds */

/** the ponds: [x, z, r] — small still pools in the hollows of the meadow (found by a scan for low, gentle, dry ground
 *  well off the paths; tools/blossom-test.mjs keeps them so). The water is the world's own (at 0); round them a mossy
 *  bank, yellow iris and marsh marigolds, white lilies out on the water. */
export const PONDS = [
  [-23435, -1425, 9], [-20905, -3295, 10], [-21455, -2470, 12], [-22445, -2965, 10], [-23050, -2305, 11], [-24040, -1205, 9],
  [-22170, -2580, 9], [-20685, -3130, 9], [-23765, -3900, 12], [-21950, -2525, 9], [-20960, -2525, 11], [-20740, -3625, 16],
  [-21125, -3845, 11], [-23545, -1205, 12], [-21455, -2800, 10], [-21290, -3130, 13], [-23325, -2525, 15], [-22280, -1370, 12],
  [-23105, -2525, 11], [-22610, -2525, 11],
];
const POND_GRID = 400, pondCells = new Map(), NONE = [];
for (const p of PONDS) for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { // each pond listed in its cell and the ones round it
  const k = (Math.floor(p[0] / POND_GRID) + di) * 100003 + Math.floor(p[1] / POND_GRID) + dj;
  (pondCells.get(k) || pondCells.set(k, []).get(k)).push(p);
}
/** the ponds near (x, z) (those in its 400 m cell and the cells round it) */
const pondsNear = (x, z) => pondCells.get(Math.floor(x / POND_GRID) * 100003 + Math.floor(z / POND_GRID)) || NONE;
/** (m, scaled) how far into a pond: < 1 inside its water's edge, its outline wandering a little */
function pondD(p, x, z) {
  const d = Math.hypot(x - p[0], z - p[1]);
  return (d + vnoise(x * 0.09 + p[0] * 0.01, z * 0.09) * p[2] * 0.22) / p[2];
}
/** Cut the ponds into the finished ground (world.js, after the everyday unevenness): out.h, and out.pond (0..1 the
 *  pond and its bank: no surf there, a mossy bank, not sand) */
export function carvePonds(x, z, h, out) {
  out.h = h; out.pond = 0;
  if (!PONDS.length) return out;
  for (const p of pondsNear(x, z)) {
    const k = pondD(p, x, z);
    if (k > 2.4) continue;
    const bed = -0.35 - 0.65 * (1 - sstep(0, 0.85, k)); // ~1 m deep in the middle, shelving to the edge
    const bank = 1 + Math.max(11, p[2] * 0.9) / p[2]; // the bank eases back up to the land over ~11 m
    out.h = Math.min(out.h, h + (bed - h) * (1 - sstep(0.85, bank, k)));
    out.pond = Math.max(out.pond, 1 - sstep(1, bank + 0.25, k));
  }
  return out;
}
/** m from the nearest pond's water's edge (negative: on it), Infinity with none near */
export function pondEdge(x, z) {
  let best = Infinity;
  for (const p of pondsNear(x, z)) best = Math.min(best, (pondD(p, x, z) - 1) * p[2]);
  return best;
}

/* ------------------------------------------------------------------------------ the groves and the meadow */

/** the trees out in the hills: one chance per TREE_CELL square, thick in the groves, here and there in the open
 *  meadow, none on the paths or by the ponds' water (and none right by the avenue: its own rows are there) */
export const TREE_CELL = 11;
/** 0..1: how much of a grove this is (soft noise) */
export const groveAt = (x, z) => sstep(0.08, 0.3, vnoise(x * 0.006 + 11, z * 0.006 - 4) + vnoise(x * 0.02 - 6, z * 0.02 + 2) * 0.25);
/** Which tree grows where. Each kind holds its own stretch of country (a field of soft noise a few hundred metres
 *  across); the cherries everywhere else, each grove mostly in one shade of pink. Mixed only along the edges. */
const TREE_FIELDS = [ // kind, noise offset, how strongly it holds its ground
  ['peach', 31, -17, 1.25], ['almond', -23, 41, 1.2], ['redbud', 7, 29, 1.1], ['tibetan', -37, -5, 1.15],
];
export function treeKindAt(x, z, jit) {
  let best = 'cherry', bv = 0.55 + jit * 0.25;
  for (const [k, ox, oz, m] of TREE_FIELDS) {
    const v = sstep(0.3, 0.6, vnoise(x * 0.0035 + ox, z * 0.0035 + oz)) * m + jit * 0.25;
    if (v > bv) { bv = v; best = k; }
  }
  if (best !== 'cherry') return best;
  const shade = vnoise(x * 0.009 - 13, z * 0.009 + 21) + (jit - 0.5) * 0.35; // a grove's shade of pink
  return shade < -0.2 ? 'cherryA' : shade < 0.2 ? 'cherryB' : 'cherryC';
}
/** the tree of cell (i, j), before the ground has its say: { x, z, kind, s (0..1 size) } or null */
export function blossomTree(i, j) {
  const x = (i + 0.15 + hash2(i * 7 + 3, j * 5 - 1) * 0.7) * TREE_CELL, z = (j + 0.15 + hash2(i * 3 - 8, j * 11 + 2) * 0.7) * TREE_CELL;
  const f = blossomField(x, z);
  if (f < 0.35) return null;
  const g = groveAt(x, z), r = hash2(i * 13 + 5, j * 17 - 9), sc = hash2(i * 29 + 1, j * 31 - 3);
  const lone = g < 0.05 && r > 0.992; // an old cherry standing alone in the open meadow
  if (!lone && r >= (0.05 + 0.9 * g) * sstep(0.35, 0.7, f)) return null; // (the groves close-set, crowns touching)
  if (avenueDist(x, z) < AVE_ROW + 4 || trailDist(x, z) < 3.5 || pondEdge(x, z) < 3) return null;
  return { x, z, kind: lone ? 'cherryOld' : treeKindAt(x, z, hash2(i * 19 - 4, j * 23 + 7)), s: lone ? 0.6 + sc * 0.4 : sc };
}
/** 0..1: petals fallen on the ground here (under the hills' trees and along the avenue), by the trees' places alone */
export function petalsAt(x, z) {
  const i0 = Math.floor(x / TREE_CELL), j0 = Math.floor(z / TREE_CELL);
  let best = 0;
  for (let j = j0 - 1; j <= j0 + 1; j++) for (let i = i0 - 1; i <= i0 + 1; i++) {
    const t = blossomTree(i, j);
    if (!t || t.kind === 'tibetan') continue; // (the Tibetan cherry is in leaf: no petals under it)
    const d = Math.hypot(t.x - x, t.z - z);
    best = Math.max(best, (1 - sstep(2.2, 5.5 + t.s * 1.5, d)) * (t.kind === 'almond' ? 0.7 : 1));
  }
  const ad = avenueDist(x, z);
  if (ad < AVE_ROW + 6) best = Math.max(best, 0.75 * (1 - sstep(AVE_ROW + 1, AVE_ROW + 6, ad)), avenuePath(x, z) * 0.5);
  return best * (0.75 + 0.25 * (vnoise(x * 0.4, z * 0.4) * 0.5 + 0.5));
}

/** the shrubs: azalea and spirea in clumps (a few metres across) round the groves' edges and along the banks; which
 *  one holds a stretch of ground: its own field. 0..1 how likely a shrub is here, and its kind */
export function shrubAt(x, z) {
  const clump = sstep(0.25, 0.55, vnoise(x * 0.07 + 3, z * 0.07 - 8));
  return [clump, vnoise(x * 0.012 - 5, z * 0.012 + 9) > 0 ? 'azalea' : 'spirea'];
}

/** The wildflowers. Each kind has its own patches (soft noise some tens of metres across) and its own ground:
 *  sun (the open meadow), shade (under the groves), dry (the sunny slopes), wet (round the water). Where its patch
 *  and its ground meet it holds sway; between patches they mix. [kind, colour family, noise offset, scale, ground] */
export const FLOWERS = [
  ['cosmos', 0, 2, -5, 0.022, 'sun'], ['muhly', 0, 13, 4, 0.03, 'sun'], ['coneflower', 0, -9, 7, 0.028, 'sun'],
  ['daisy', 1, -7, 3, 0.025, 'any'], ['yarrow', 1, 5, -11, 0.03, 'dry'],
  ['cornflower', 2, 9, 1, 0.024, 'sun'], ['lupine', 2, -3, -8, 0.03, 'sun'], ['bluebell', 2, 17, -2, 0.03, 'shade'],
  ['poppy', 3, -3, -9, 0.026, 'sun'], ['calpoppy', 3, 11, 6, 0.032, 'dry'], ['susan', 3, -13, 9, 0.028, 'dry'], ['gazania', 3, 7, 13, 0.034, 'dry'],
  ['iris', 4, 19, 17, 0.05, 'wet'], ['marigold', 4, -19, 23, 0.05, 'wet'],
];
/** each wildflower's weight here (as FLOWERS), out: an array to write into. shade, dry, wet: 0..1 */
export function flowerWeights(x, z, shade, dry, wet, out) {
  for (let i = 0; i < FLOWERS.length; i++) {
    const [, , ox, oz, sc, ground] = FLOWERS[i];
    const patch = sstep(-0.05, 0.45, vnoise(x * sc + ox, z * sc + oz)) + 0.04;
    const fit = ground === 'sun' ? 1 - 0.85 * shade : ground === 'shade' ? 0.04 + 1.5 * shade : ground === 'dry' ? (0.25 + dry) * (1 - 0.7 * shade) : ground === 'wet' ? wet * 1.5 : 0.6;
    out[i] = patch * fit * (ground === 'wet' ? 1 : 1 - wet * 0.8);
  }
  return out;
}
const _w = new Array(FLOWERS.length).fill(0);
/** the wildflowers: how much each colour holds sway here, 0..1 [pink, white, blue-violet, red-gold] (the ground's tint) */
export function flowerDrifts(x, z) {
  flowerWeights(x, z, groveAt(x, z), 0, 0, _w);
  const c = [0, 0, 0, 0, 0];
  let tot = 0;
  for (let i = 0; i < FLOWERS.length; i++) { c[FLOWERS[i][1]] += _w[i]; tot += _w[i]; }
  for (let k = 0; k < 4; k++) c[k] = Math.min(1, (c[k] / (tot || 1)) * 2.2);
  return c;
}
/** 0..1: how thick the wildflowers grow here (open meadow most; thinner in the groves' shade) */
/** where the wildflowers stand (0..1): close-set drifts with a soft rim, and nothing at all between them (seen from
 *  above, a lone flower card is a thin cross; massed, they read as a carpet). Thicker by the water's edge is the
 *  planner's business (wonderFloraPlan.js); fewer in the groves' shade. */
export function flowerPatch(x, z) {
  const n = vnoise(x * 0.045 - 13, z * 0.045 + 21) * 0.5 + 0.5 + vnoise(x * 0.16 + 2, z * 0.16 - 5) * 0.07;
  return sstep(0.5, 0.58, n + 0.06 * (flowerThick(x, z) - 0.6) - 0.08 * groveAt(x, z));
}

/** where the spring grass grows long (0..1): tussocks massed in their own patches, the short sward between them bare
 *  ground (grass.js), and none in the flower drifts */
export function swardAt(x, z) {
  const n = vnoise(x * 0.085 + 5, z * 0.085 - 8) * 0.5 + 0.5 + vnoise(x * 0.3 - 1, z * 0.3 + 3) * 0.06;
  return sstep(0.47, 0.52, n) * (1 - flowerPatch(x, z));
}

export function flowerThick(x, z) {
  return (0.5 + 0.5 * sstep(-0.1, 0.4, vnoise(x * 0.01 - 4, z * 0.01 + 6))) * (1 - 0.5 * groveAt(x, z));
}

/** the name of the ground here (progress.js, the HUD), or null */
export const blossomPlace = (x, z) => (blossomField(x, z) > 0.55 ? (avenueDist(x, z) < 14 ? 'Cherry blossom avenue' : 'Cherry blossom hills') : null);
