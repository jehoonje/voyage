// The desert's rock arches (jehoon asked for arch-shaped rock hills, as in a picture of a red desert): great fins of
// layered sandstone with a window worn through, standing alone on the sand, 20 to 40 m long and up to 20 m high, so
// they mark the skyline from far off. Where they stand is a hash on a coarse grid, the same for everyone; each one
// picks a level patch of open desert (no oasis, no steep dune) and its own size, height, thickness and turn.
//
// Two shapes (ARCH, a slender fin with a wide window, and ARCH_B, a squat butte with a smaller window near one end;
// each in its own metres: x along the fin, y up, z across) are sculpted in treeModels.js (buildArch) and
// drawn by archView.js; this module says where they stand, and gives the same shape to the walking: from the side
// the rock is a wall, under the window you walk through, and from above it is somewhere to stand (as the homes'
// roofs are: physics.setRoofs).
import { sample, biome } from './world.js';
import { hash2, sstep } from './noise.js';

/** the model's measure: length, height, thickness at the foot, the window's span and height, the rounding of its
 * ends, and the window a little off the middle (turned half round, an arch shows its window off to the other side) */
export const ARCH = { L: 30, H: 18.5, T: 7.5, S: 15, Ho: 10.5, R: 2.2, win: 1.5, lean: 0.1 };
/** the second kind: a squat butte of the same rock, thick and broad, a smaller window worn through near one end */
export const ARCH_B = { L: 36, H: 23, T: 13, S: 9.5, Ho: 7.5, R: 3.2, win: -8, lean: 0.22, cell: 0.56 };
export const ARCH_KINDS = [ARCH, ARCH_B];
/** past this distance an arch is drawn from a coarser sculpt (a fifth of the triangles): at 350 m and more the two
 * look the same, and the desert's arches cost the phone far less */
export const ARCH_NEAR = 350;
export const farCell = (A) => (A.cell || 0.42) * 2.3;
export const ARCH_GRID = 520;
const CHANCE = 0.55, TRIES = 8;

/** the fin's half thickness at height y (in the model's measure): it narrows upward */
/** the fin's half length at height y: its ends lean in as it rises */
export const halfL = (A, y) => (A.L / 2) * (1 - A.lean * Math.max(0, Math.min(1, y / A.H)));
export const halfT = (y, A = ARCH) => (A.T * (1 - 0.28 * Math.max(0, Math.min(1, y / A.H)))) / 2;

const cache = new Map();
/** the arch on grid square (ci, cj), or null: { x, z, y (its foot), ang, sx, sy, sz (its stretch), ox (the window off the middle), kind (ARCH_KINDS) } */
export function archSite(ci, cj) {
  const key = ci * 100003 + cj;
  if (cache.has(key)) return cache.get(key);
  let out = null;
  if (hash2(ci * 7 + 3, cj * 13 - 5) < CHANCE) {
    for (let k = 0; k < TRIES && !out; k++) {
      const x = (ci + 0.15 + 0.7 * hash2(ci * 3 + k * 17, cj * 5 - k * 3)) * ARCH_GRID, z = (cj + 0.15 + 0.7 * hash2(ci * 11 - k * 5, cj * 7 + k * 13)) * ARCH_GRID;
      const ang = hash2(ci + k * 31, cj - k * 7) * Math.PI * 2, sx = 0.7 + 0.6 * hash2(ci * 5 + k, cj * 3 + 1), sy = 0.75 + 0.5 * hash2(ci - 9, cj * 2 + k), sz = 0.85 + 0.35 * hash2(ci + 4 * k, cj - 3);
      const kind = hash2(ci * 13 + k, cj * 17 - k) < 0.4 ? 1 : 0, A = ARCH_KINDS[kind];
      const ca = Math.cos(ang), sa = Math.sin(ang), hl = (A.L / 2) * sx, ht = (A.T / 2 + 1.5) * sz;
      let lo = Infinity, hi = -Infinity, ok = true;
      for (const [u, v] of [[0, 0], [-hl, 0], [hl, 0], [-hl * 0.6, ht], [-hl * 0.6, -ht], [hl * 0.6, ht], [hl * 0.6, -ht], [0, ht], [0, -ht]]) {
        const px = x + ca * u - sa * v, pz = z + sa * u + ca * v, s = sample(px, pz);
        if (biome(s) !== 'desert' || s.oasis > 0 || s.wet || s.lift) { ok = false; break; }
        lo = Math.min(lo, s.h); hi = Math.max(hi, s.h);
      }
      if (ok && hi - lo < 4.5 && lo > 3) out = { x, z, y: lo - 0.6, ang, sx, sy, sz, ox: A.win, kind };
    }
  }
  if (cache.size > 20000) cache.clear();
  cache.set(key, out);
  return out;
}

/** every arch whose square lies within r metres of (x, z) */
export function archesNear(x, z, r) {
  const res = [], c0 = Math.floor((x - r) / ARCH_GRID), c1 = Math.floor((x + r) / ARCH_GRID), d0 = Math.floor((z - r) / ARCH_GRID), d1 = Math.floor((z + r) / ARCH_GRID);
  for (let cj = d0; cj <= d1; cj++) for (let ci = c0; ci <= c1; ci++) { const a = archSite(ci, cj); if (a) res.push(a); }
  return res;
}

/** a world point in an arch's own measure: u along the fin, v across (both in the model's metres) */
function local(a, x, z) {
  const dx = x - a.x, dz = z - a.z, ca = Math.cos(a.ang), sa = Math.sin(a.ang);
  return [(ca * dx + sa * dz) / a.sx, (-sa * dx + ca * dz) / a.sz];
}

/** the rock's top over a point along the fin (model metres from the foot): the rounded ends come down */
const topAt = (u, A) => { const e = Math.abs(u) - (halfL(A, A.H) - A.R); return A.H - 0.6 - (e > 0 ? A.R * (1 - Math.sqrt(Math.max(0, 1 - (e / A.R) ** 2))) : 0); };
/** the window's underside over a point along the fin, or -Infinity where the rock comes down to the ground */
const underAt = (u, A) => { const t = (u - A.win) / (A.S / 2); return Math.abs(t) < 1 ? A.Ho * Math.sqrt(1 - t * t) : -Infinity; };

/** the arches over (x, z) as slabs for the walking: [{ under, top }] (world y); a wall from the side, a floor above */
export function archRoofsAt(x, z) {
  const res = [];
  for (const a of archesNear(x, z, 30)) {
    const [u, v] = local(a, x, z);
    const A = ARCH_KINDS[a.kind];
    if (Math.abs(u) > halfL(A, A.H * 0.5) - 0.3) continue;
    const top = topAt(u, A), under = underAt(u, A);
    if (Math.abs(v) > halfT(under > 0 ? (under + top) / 2 : top * 0.5, A) * 0.92) continue;
    res.push({ under: under > 0 ? a.y + under * a.sy : a.y - 60, top: a.y + top * a.sy });
  }
  return res;
}

/** how far inside an arch's foot (plus a margin) a point is: > 0 keeps cacti, rocks and plants off it */
export function archClear(x, z, margin = 2) {
  for (const a of archesNear(x, z, 30)) {
    const [u, v] = local(a, x, z);
    const A = ARCH_KINDS[a.kind];
    if (Math.abs(u) < A.L / 2 + margin / a.sx + 2 && Math.abs(v) < A.T / 2 + margin / a.sz + 1.5) return true;
  }
  return false;
}

/** a place to see one from, for links and tests: the nearest arch to (x, z) within r metres */
export function nearestArch(x, z, r = 3000) {
  let best = null, bd = Infinity;
  for (const a of archesNear(x, z, r)) { const d = Math.hypot(a.x - x, a.z - z); if (d < bd) { bd = d; best = a; } }
  return best;
}
export const archFade = (d, far) => 1 - sstep(far * 0.85, far, d);
