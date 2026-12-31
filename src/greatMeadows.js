// The great meadows (먼 초원): past the great mesas, where the desert ends (some 40 km from the plazas), one stretch of
// open grass hills behind each of the four mesa countries (greatMesas.js), some four and a half kilometres across: whoever
// walks on out through the mesas comes over a rise into it. Made after jehoon's pictures (Dec 31). One land with several
// faces, passing into each other as one walks:
//
//   swell   the quiet ground everywhere between: broad green swells one behind another, short young grass, golden patches
//   fir     smooth rounded hills of warm yellow-green and golden grass, tiny yellow flowers through it, and dark firs in
//           small tight groups and singly along the ridges
//   daisy   long green hillsides white with daisies, up to the ridge
//   fold    steep-sided velvet hills folding into each other like cloth: rounded ridges, soft deep valleys, nothing but grass
//   wind    a plain of tall fine grass, like young barley, the wind running over it in long waves
//
//   LEA_FIELDS             where they are: { a, x, z, s, c, flip, spots: [{ kind, u, v }] } (u: outward, v: across, m from its middle)
//   greatMeadowAt(x, z, h) the ground there, given h as the land had it: k (0..1 how much of a meadow), h, and how much of
//                          each face it is: fir, daisy, fold, wind (0..1; what is left of 1 is swell)
//   leaGold, leaDaisy, leaYellow   what grows and what colour it is (world.js, grass.js, leaFlowers.js)
//   firAt, firsIn          its firs: one to a 4 m square of the chunks' own planting (chunks.js), or none
//
// A new face: a word in FACES, its hills in ROLL, a place for it in SPOTS, and its colour in world.js.
//
// Pure functions of (x, z), the same for everyone (world.js asks). Nothing nearer than 40 km from the plazas is touched.
import { vnoise, sstep, hash2 } from './noise.js';
import { MESA_FIELDS } from './greatMesas.js';

export const LEA_FROM = 40000; // m from the middle of the plazas: none of it nearer than this
export const LEA_R = 42600, HALF = 2200, EDGE = 420; // m: how far out a field's middle lies; half its side; how wide its edge is
const WOB = 190; // m: how far the edge wanders
const OUT = HALF + EDGE + WOB;
export const FACES = ['fir', 'daisy', 'fold', 'wind'];
const SPOTS = [[-780, -980], [-640, 1020], [960, -900], [860, 900]]; // (where the faces lie in a field: u outward, v across)
const SPOT_R = 830, SPOT_EDGE = 190;
export const LEA_FIELDS = MESA_FIELDS.map(({ a }, i) => ({
  a, x: Math.sin(a) * LEA_R, z: Math.cos(a) * LEA_R, s: Math.sin(a), c: Math.cos(a), flip: i & 1 ? -1 : 1,
  spots: SPOTS.map(([u, v], n) => ({ kind: FACES[(n + i) % 4], u, v: v * (i & 1 ? -1 : 1) })), // (each field in another order)
}));

/** the field (x, z) is in, or null */
export function leaFieldAt(x, z, pad = 0) {
  const r2 = x * x + z * z;
  if (r2 < (LEA_FROM - pad) ** 2 || r2 > (LEA_R + OUT * 1.42 + pad) ** 2) return null;
  for (const f of LEA_FIELDS) {
    const dx = x - f.x, dz = z - f.z;
    if (Math.abs(dx * f.s + dz * f.c) < OUT + pad + 400 && Math.abs(dx * f.c - dz * f.s) < OUT + pad) return f;
  }
  return null;
}
/** world (x, z) of a place in a field: u m outward from its middle, v m across */
export const leaPlace = (f, u, v) => [f.x + f.s * u + f.c * v, f.z + f.c * u - f.s * v];

const BASE = 11;
const round = (n, e) => Math.sqrt(n * n + e * e) - e; // (|n|, its crease eased)
/** each face's own hills: m over the base */
const ROLL = {
  // swells one behind another, long across the way one comes, and slower ones under them
  swell: (x, z, u, v) => (vnoise(u * 0.0088 + v * 0.0017 + 3, v * 0.0026 - u * 0.0009 - 8) * 0.5 + 0.5) * 13 + vnoise(x * 0.0023 + 40, z * 0.0023) * 4,
  // rounded hills: broad smooth heads, wide dips between
  fir: (x, z) => { const n = vnoise(x * 0.0073 + 12, z * 0.0073 - 31) * 0.5 + 0.5, m = vnoise(x * 0.0155 - 7, z * 0.0155 + 2); return n * n * (3 - 2 * n) * 18 + m * 2.2; },
  // long hillsides rising to a ridge
  daisy: (x, z, u, v) => (1 - round(vnoise(u * 0.0062 + 9, v * 0.0044 + 5), 0.2) * 1.5) * 22 + vnoise(x * 0.013 + 1, z * 0.013) * 1.8,
  // cloth: round-backed folds with soft creases between, big ones and, running down their sides, smaller ones
  fold: (x, z) => {
    const wx = x + vnoise(x * 0.004 - 3, z * 0.004 + 6) * 50, wz = z + vnoise(x * 0.004 + 14, z * 0.004 - 2) * 50;
    const a = round(vnoise(wx * 0.0056 - 21, wz * 0.0056 + 17), 0.1), b = round(vnoise(wx * 0.0125 + 5, wz * 0.0125 - 9), 0.1);
    return a ** 0.72 * 40 + b ** 0.8 * 13 * (0.3 + a) - 2;
  },
  // nearly level
  wind: (x, z) => 7 + vnoise(x * 0.0034 + 2, z * 0.0034 + 9) * 3.2 + vnoise(x * 0.012, z * 0.012 - 5) * 0.8,
};

export const makeLea = () => ({ k: 0, h: 0, fir: 0, daisy: 0, fold: 0, wind: 0 });
const LM = makeLea();
/** the meadow at (x, z), the land there having been h */
export function greatMeadowAt(x, z, h, out = LM) {
  out.k = out.fir = out.daisy = out.fold = out.wind = 0; out.h = h;
  const f = leaFieldAt(x, z);
  if (!f) return out;
  const dx = x - f.x, dz = z - f.z, u = dx * f.s + dz * f.c, v = dx * f.c - dz * f.s, r = Math.sqrt(x * x + z * z);
  const w1 = vnoise(x * 0.0013 + f.a * 7, z * 0.0013 + 3), w2 = vnoise(x * 0.0051 - 2, z * 0.0051 + f.a);
  // its edge: a broad rounded square that wanders; on the side toward the plazas it begins where the desert's sand ends
  const uu = u < 0 ? u * 0.8 : u, q = Math.sqrt(Math.sqrt(uu ** 4 + v ** 4)) + (w1 * 0.8 + w2 * 0.2) * WOB;
  const k = (1 - sstep(HALF, HALF + EDGE, q)) * sstep(LEA_FROM, LEA_FROM + 260, r + (w2 - 1) * 30);
  if (k <= 0) return out;
  out.k = k;
  let left = 1, roll = 0;
  for (const s of f.spots) {
    const d = Math.hypot(u - s.u, v - s.v) + (w1 * 0.55 + w2 * 0.45) * 210, w = 1 - sstep(SPOT_R - SPOT_EDGE, SPOT_R + SPOT_EDGE, d);
    if (w <= 0) continue;
    const g = Math.min(left, w); out[s.kind] = g; left -= g;
    if (g > 0) roll += g * ROLL[s.kind](x, z, u, v);
  }
  if (left > 0) roll += left * ROLL.swell(x, z, u, v);
  out.h = h + (BASE + roll + vnoise(x * 0.11, z * 0.11) * 0.05 - h) * k;
  return out;
}
/** 0..1: in one of the meadows, fading out over `fade` m past its edge (the view, the sky) */
export function leaVista(x, z, fade = 500) {
  const f = leaFieldAt(x, z, fade); if (!f) return 0;
  const dx = x - f.x, dz = z - f.z, u = dx * f.s + dz * f.c, v = dx * f.c - dz * f.s, q = Math.sqrt(Math.sqrt((u < 0 ? u * 0.88 : u) ** 4 + v ** 4));
  return 1 - sstep(HALF, HALF + fade, q);
}
/** the middle of a field's nearest face of a kind, as world (x, z) */
export function facePlace(kind, n = 0) { const f = LEA_FIELDS[n], s = f.spots.find((q) => q.kind === kind); return leaPlace(f, s.u, s.v); }

/* ------------------------------------------------------------------------------------------------ what grows there */

/** 0..1: how golden the grass is, in soft patches some tens of metres wide (the fir hills most, a little in the swells) */
export function leaGold(x, z, M) {
  const swell = Math.max(0, 1 - M.fir - M.daisy - M.fold - M.wind), much = M.fir + swell * 0.34 + M.daisy * 0.16;
  if (much < 0.02) return 0;
  const n = vnoise(x * 0.011 + 8, z * 0.017 - 5) * 0.62 + vnoise(x * 0.034 - 2, z * 0.05 + 7) * 0.3 + vnoise(x * 0.11, z * 0.16) * 0.12;
  return much * sstep(-0.42, 0.55, n);
}
/** 0..1: how thick the daisies stand; and the small yellow flowers of the fir hills */
export function leaDaisy(x, z, M) {
  if (M.daisy < 0.02) return 0;
  const n = vnoise(x * 0.021 - 4, z * 0.021 + 11) * 0.6 + vnoise(x * 0.075 + 3, z * 0.075 - 6) * 0.4;
  return sstep(0.05, 0.75, M.daisy) * (0.42 + 0.58 * sstep(-0.45, 0.25, n));
}
export function leaYellow(x, z, M) {
  const swell = Math.max(0, 1 - M.fir - M.daisy - M.fold - M.wind), much = M.fir + swell * 0.3;
  if (much < 0.02) return 0;
  return much * sstep(-0.1, 0.5, vnoise(x * 0.018 + 21, z * 0.03 - 3) * 0.7 + vnoise(x * 0.08, z * 0.08 + 5) * 0.3);
}

/* ---------- the firs ---------- */
const CLUMP = 104, VG = 4; // m: one chance of a group to such a square; the chunks' planting grid (chunks.js VEG_GRID)
const groups = new Map(), GM = makeLea();
const lay = (x, z) => greatMeadowAt(x, z, BASE, GM).h;
/** the group of firs in square (i, j), or null: { x, z, r (m), n (0..1 how close they stand) } */
export function firGroup(i, j) {
  const key = i * 131072 + j; let g = groups.get(key); if (g !== undefined) return g; g = null;
  let x = (i + 0.2 + 0.6 * hash2(i * 7 + 5, j * 11 - 3)) * CLUMP, z = (j + 0.2 + 0.6 * hash2(i * 13 - 9, j * 5 + 1)) * CLUMP;
  const f = leaFieldAt(x, z);
  if (f) {
    // (up toward the ridge near by: a few steps uphill from where the square's chance fell)
    for (let n = 0; n < 5; n++) { const h0 = lay(x, z), gx = lay(x + 9, z) - h0, gz = lay(x, z + 9) - h0, l = Math.hypot(gx, gz); if (l < 0.25) break; x += (gx / l) * 11; z += (gz / l) * 11; }
    const M = greatMeadowAt(x, z, BASE, GM), t = hash2(i * 17 + 3, j * 23 + 7), s = hash2(i * 3 - 5, j * 19 + 2);
    if (M.k > 0.97 && t < M.fir * 0.66 + (M.daisy + M.wind) * 0.035 + Math.max(0, 1 - M.fir - M.daisy - M.fold - M.wind) * 0.12)
      g = s < 0.36 ? { x, z, r: 2.6, n: 1 } : { x, z, r: 4.5 + 8.5 * ((s - 0.36) / 0.64) ** 1.5, n: 0.94, turn: s * 40, thin: 0.45 + 0.4 * hash2(i + 9, j - 4) };
  }
  if (groups.size > 6000) groups.clear();
  groups.set(key, g); return g;
}
/** does a fir stand at (x, z), the place the chunks' planting has for its square (wi, wj)? */
export function firAt(x, z) {
  const ci = Math.floor(x / CLUMP), cj = Math.floor(z / CLUMP);
  for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
    const g = firGroup(i, j); if (!g) continue;
    let dx = x - g.x, dz = z - g.z; if (Math.abs(dx) > g.r || Math.abs(dz) > g.r) continue;
    if (g.turn) { const c = Math.cos(g.turn), s = Math.sin(g.turn), a = dx * c + dz * s; dz = (dz * c - dx * s) / g.thin; dx = a; } // (a group is longer than it is wide)
    if (dx * dx + dz * dz < g.r * g.r) return true;
  }
  return false;
}
/** the chunks' own place for a plant in square (wi, wj) of their grid, as chunks.js _vegetation has it */
export const plantAt = (wi, wj) => [(wi + hash2(wi, wj * 5 + 9)) * VG, (wj + hash2(wi * 11 + 3, wj)) * VG];
/** a fir's own number (0..1: its size, its turn, its shade) from the one the chunks give a plant: none of them small */
export const firSize = (rr) => 0.3 + 0.7 * rr;
/** every fir within a square of land, into out: [x, z, its number] each (for the far ones: leaFirs.js) */
export function firsIn(x0, z0, x1, z1, out = []) {
  for (let cj = Math.floor(z0 / CLUMP) - 1; cj <= Math.floor(z1 / CLUMP) + 1; cj++) for (let ci = Math.floor(x0 / CLUMP) - 1; ci <= Math.floor(x1 / CLUMP) + 1; ci++) {
    const g = firGroup(ci, cj); if (!g || g.x + g.r < x0 || g.x - g.r > x1 || g.z + g.r < z0 || g.z - g.r > z1) continue;
    for (let wj = Math.floor((g.z - g.r) / VG) - 1; wj <= Math.floor((g.z + g.r) / VG); wj++) for (let wi = Math.floor((g.x - g.r) / VG) - 1; wi <= Math.floor((g.x + g.r) / VG); wi++) {
      if (hash2(wi * 3 + 1, wj * 7 + 2) > 0.82) continue; // (the chunks' planting leaves these squares empty)
      const [x, z] = plantAt(wi, wj);
      if (x >= x0 && x < x1 && z >= z0 && z < z1 && firAt(x, z)) out.push([x, z, firSize(hash2(wi + 77, wj - 31))]);
    }
  }
  return out;
}
