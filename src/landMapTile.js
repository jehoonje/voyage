// One tile of the land's map (landMap.js): how high the ground is, every few metres, as half floats. Pure, so it can be worked
// out off the main thread (landMapWorker.js).
import { sample } from './world.js';

export const STEP = 5, TILE = 32, TILES = 16, N = TILE * TILES, SPAN = N * STEP, TSIZE = TILE * STEP; // m a texel; texels to a tile; tiles across; texels across; m across; m a tile
export const LOW = -60, TOP = 12; // m: no deeper, no higher is told (the sea's floor is dark by then, and the shore far behind)

const f = new Float32Array(1), u = new Uint32Array(f.buffer);
/** a number as a half float (small ones only: |v| < 60000) */
export function half(v) {
  f[0] = v; const b = u[0], s = (b >>> 16) & 0x8000, e = ((b >>> 23) & 255) - 112; if (e <= 0) return s; return s | (e << 10) | ((b >>> 13) & 0x3ff);
}
/** the height the map tells at (x, z): below 0 only where there is water (a salt pan or a dry bed may lie lower than the sea; the burning ring has its own pools) */
export function heightOf(x, z) { const s = sample(x, z); return s.h < 0 && (s.salt || s.fire > 0.5) ? 1.5 : Math.min(TOP, Math.max(LOW, s.h)); }

const ONE = half(1);
/** rows of it, a few at a time (yields): TILE × TILE pairs, its height and 1 (it is there) */
export function* tileRows(ti, tj) {
  const out = new Uint16Array(TILE * TILE * 2);
  for (let j = 0; j < TILE; j++) {
    for (let i = 0; i < TILE; i++) { const k = (j * TILE + i) * 2; out[k] = half(heightOf((ti * TILE + i + 0.5) * STEP, (tj * TILE + j + 0.5) * STEP)); out[k + 1] = ONE; }
    if (j % 4 === 3) yield;
  }
  return out;
}
