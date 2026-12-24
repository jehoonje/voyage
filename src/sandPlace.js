// Where the everyday wind over the sand blows (sandWind.js says when): about the tall dunes and the cliffs, and not
// where palms stand by water: the beaches, the river banks and the oases keep still (jehoon, Dec 24: "야자수있는
// 해변같으데는 좀 모래바람없이 놔두고 절벽이나 사구있는쪽중심으로만").
//
// It is read off the land itself, so it follows the dunes wherever they are put and however tall they grow: is
// there a tall dune or a cliff near here, and how far is it to low ground by water. Judged at the corners of a grid
// and blended between them, so it fades over a hundred metres and more, never at a line. No three.js here.
import { sample, oasesAround } from './world.js';
import { sstep } from './noise.js';

export const GRID = 40, REACH = 4; // m; squares looked at each way (160 m)
/** what makes a place windy: the great dunes this tall (m), or a cliff: the ground dropping this much (m) in 20 */
export const DUNE = [4, 9], CLIFF = [9, 14];
/** it reaches this far (m) round a dune or a cliff: in full up to the first, nothing past the second */
export const ROUND = [60, 150];
/** this far (m) from low ground by water: still up to the first, blowing in full past the second */
export const SHORE = [45, 130];
const LOW = 2.6; // m over the sea: the beaches and banks (world.js calls it beach under 2.2)

const land = new Map(), field = new Map(), key = (i, j) => i * 100003 + j;
let left = Infinity; // how many more points of land may be looked at this frame
const RING = []; for (let j = -REACH; j <= REACH; j++) for (let i = -REACH; i <= REACH; i++) { const d = Math.hypot(i, j) * GRID; if (d <= REACH * GRID) RING.push([i, j, d, 1 - sstep(ROUND[0], ROUND[1], d)]); }

const low = (s) => s.h < LOW || s.riv || s.swamp > 0.4 || s.marsh > 0.4;
/** the land at a corner of the grid: -1 low ground by water, else 0..1 how much of a dune or a cliff it is */
function ground(i, j) {
  const k = key(i, j); let v = land.get(k); if (v !== undefined) return v;
  if (left <= 0) return undefined; left--;
  // (four looks to a square: a little stream or pool between the corners is seen too)
  const x = i * GRID, z = j * GRID, a = sample(x, z), b = sample(x + 20, z), c = sample(x, z + 20), d = sample(x + 20, z + 20);
  if (low(a) || low(b) || low(c) || low(d)) v = -1;
  else v = Math.max(sstep(DUNE[0], DUNE[1], a.dune || 0), sstep(CLIFF[0], CLIFF[1], Math.max(Math.abs(b.h - a.h), Math.abs(c.h - a.h), Math.abs(d.h - b.h), Math.abs(d.h - c.h))));
  land.set(k, v); return v;
}
/** at a corner of the grid: { m: 0..1 how near a dune or a cliff, f: 0..1 how far from low ground by water }, or undefined while the land round it is not all known yet */
function corner(i, j) {
  const k = key(i, j); let v = field.get(k); if (v !== undefined) return v;
  let most = 0, shore = 1e9;
  for (const [a, b, d, w] of RING) { const g = ground(i + a, j + b); if (g === undefined) return undefined; if (g < 0) shore = Math.min(shore, d); else most = Math.max(most, g * w); }
  v = { m: most, f: sstep(SHORE[0], SHORE[1], shore) }; field.set(k, v); return v;
}
/** 0..1: an oasis and its palms keep still too; the wind comes back over the sand about it */
function byOasis(x, z) {
  let v = 1; for (const o of oasesAround(x, z)) { const r = o.R * o.a; v = Math.min(v, sstep(r * 1.6 + 4, r * 3 + 18, Math.hypot(x - o.x, z - o.z))); } return v;
}
/** a new frame: at most so many new points of land looked at in it (the rest in the frames after) */
export function sandPlaceBudget(n) { left = n; if (land.size > 20000) { land.clear(); field.clear(); } }
const at = (c, all) => Math.max(c.m, all) * c.f;
/** how much of the wind (0..1) blows at (x, z); 0 while that is not known yet. all: 0..1 it blows this much over the
 *  open flats too (a great storm's last sand), but still not by the palms */
export function sandPlace(x, z, all = 0) {
  const u = x / GRID, w = z / GRID, i = Math.floor(u), j = Math.floor(w), fx = u - i, fz = w - j;
  const a = corner(i, j), b = corner(i + 1, j), c = corner(i, j + 1), d = corner(i + 1, j + 1); if (!a || !b || !c || !d) return 0;
  const v = (at(a, all) * (1 - fx) + at(b, all) * fx) * (1 - fz) + (at(c, all) * (1 - fx) + at(d, all) * fx) * fz; return v > 0.001 ? v * byOasis(x, z) : 0;
}
