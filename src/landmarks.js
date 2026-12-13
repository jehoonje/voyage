// The landmarks a map can name: mines, old ruins and treehouse lookouts.
//
// Where they stand is a hash on the same coarse grids the world builds them on (mines.js, ruins.js),
// so this module can answer "what is over there?" without building a thing — the same answer on
// every visit and for every player, and nothing named that a walk would not find there. Only the
// sites near the ground being asked about are looked up, and each one is remembered, so panning the
// map costs nothing after the first look.
import { site as mineSite } from './mines.js';
import { site as ruinSite } from './ruins.js';
import { site as lookoutSite, LOOKOUT_CELL } from './lookouts.js';

/** the grid each kind stands on (kept in step with the CELL of its own module) */
export const MINE_CELL = 132;
export const RUIN_CELL = 168;
export const KINDS = ['mine', 'ruin', 'lookout'];
export const LANDMARK_NAME = { mine: 'Mine', ruin: 'Ruin', lookout: 'Lookout' };

const GRID = { mine: MINE_CELL, ruin: RUIN_CELL, lookout: LOOKOUT_CELL };
const SITE = { mine: (i, j) => mineSite(i, j), ruin: (i, j) => ruinSite(i, j), lookout: (i, j) => lookoutSite(i, j) };
const CACHE_MAX = 40000;
const cache = new Map(); // "kind:ci,cj" → site (with its kind) or null

function at(kind, ci, cj) {
  const k = kind + ':' + ci + ',' + cj;
  if (cache.has(k)) return cache.get(k);
  const found = SITE[kind](ci, cj);
  const s = found ? { ...found, kind } : null;
  if (cache.size > CACHE_MAX) cache.clear(); // a long wander should not grow without end
  cache.set(k, s);
  return s;
}

/** the landmark of a kind on its own grid square (ci, cj), or null; and how wide each kind's squares are */
export const siteAt = (kind, ci, cj) => at(kind, ci, cj);
export const LANDMARK_GRID = GRID;

/** forget what was worked out (the meeting camps' own mines came in after some cells were looked at) */
export function forgetLandmarks() { cache.clear(); }

/** every landmark whose centre lies inside the world rectangle x0..x1, z0..z1 (metres) */
export function landmarksIn(x0, x1, z0, z1) {
  if (x1 < x0) { const t = x0; x0 = x1; x1 = t; }
  if (z1 < z0) { const t = z0; z0 = z1; z1 = t; }
  const out = [];
  for (const kind of KINDS) {
    const cell = GRID[kind];
    const ci0 = Math.floor(x0 / cell), ci1 = Math.floor(x1 / cell);
    const cj0 = Math.floor(z0 / cell), cj1 = Math.floor(z1 / cell);
    for (let cj = cj0; cj <= cj1; cj++) for (let ci = ci0; ci <= ci1; ci++) {
      const s = at(kind, ci, cj);
      if (s && s.x >= x0 && s.x <= x1 && s.z >= z0 && s.z <= z1) out.push(s);
    }
  }
  return out;
}

/** landmark sites within `radius` metres of (px,pz), nearest first, each with its distance `d` */
export function sitesWithin(kind, px, pz, radius) {
  const cell = GRID[kind], scan = Math.ceil(radius / cell) + 1, out = [];
  const ci0 = Math.floor(px / cell), cj0 = Math.floor(pz / cell);
  for (let dj = -scan; dj <= scan; dj++) for (let di = -scan; di <= scan; di++) {
    const s = at(kind, ci0 + di, cj0 + dj);
    if (!s) continue;
    const d = Math.hypot(s.x - px, s.z - pz);
    if (d <= radius) out.push({ ...s, d });
  }
  return out.sort((a, b) => a.d - b.d);
}
