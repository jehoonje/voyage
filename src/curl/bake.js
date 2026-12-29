// The land laid out as a picture (?curl): what the ground's colour is and how high it lies, every CELL metres for SPAN / 2 round one.
//
// The far land (../farland.js) is a sheet with a corner every 24 m, and everything it knows (this is sea, this is wood, this
// green, how steep) it knows at the corners. For a horizon that is plenty; stood up as a wall, or hung overhead, its shores
// were great straight triangles, with brown strips where one corner lay in the water and the next up on the bank (jehoon's
// phone, Dec 29: "먼곳이좀 깨지네"). So the same land is asked at every 4 m and kept in two small pictures; the sheet's shader reads
// them at every dot of the screen (the shore is where the height passes 0, not where a triangle ends) and its corners take
// their height from them. Not one triangle more. The pictures wrap round: walking on, only a new strip at the edge is worked out.
// Which trees stand there is picked from the same samples (crowns.js).
import * as THREE from 'three';
import { sample, biome, groundColor, autumnAt, winterAt } from '../world.js';
import { hash2, vnoise } from '../noise.js';
import { pickVegetation, TALL } from '../vegetation.js';
import { groveAt } from '../blossom.js';
import { woodTone } from '../farland.js';
import { CHUNK } from '../reach.js';
import { SIDE } from './bend.js';

export const CELL = 4, SQ = CHUNK / CELL, N = SIDE * SQ; // SQ: cells to a side of a square of ground (SIDE of those to a side of the picture)
const WOOD = { forest: [0.25, 0.37, 0.16], jungle: [0.2, 0.36, 0.14], swamp: [0.27, 0.31, 0.16] }, CHERRY = [0.9, 0.7, 0.78]; // (as farland.js has them)
const KEEP = 0.42, WIDER = 1.42, CONE = new Set(['pine', 'snowpine']); // KEEP: this share of the trees, WIDER by so much
const LOOK = { pine: [0.13, 0.25, 0.15], snowpine: [0.62, 0.7, 0.74], broad: [0.24, 0.38, 0.13], birch: [0.4, 0.5, 0.18], jungle: [0.16, 0.36, 0.12], willow: [0.36, 0.47, 0.2], palm: [0.3, 0.45, 0.2] };
const wrap = (i, n) => ((i % n) + n) % n;

/** the tree of one cell, if a tall one stands there (chunks.js picks by the same chances), pushed to out: x, y, z, size, turn, cone?, r, g, b */
function tree(wi, wj, x, z, s, b, out) {
  const r = hash2(wi * 3 + 1, wj * 7 + 2); if (r > 0.57 || hash2(wi * 19 - 3, wj * 23 + 5) > KEEP) return;
  if (b === 'sea' || b === 'river' || b === 'desert' || b === 'volcano' || s.wet || s.h < 0.6) return;
  const stand = vnoise(x * 0.0035 + 61, z * 0.0035 - 14), rr = hash2(wi + 77, wj - 31); let t = pickVegetation(b, r, s.h, stand, 0), c;
  if (s.bloom > 0.4) { if (groveAt(x, z) < 0.35) return; t = 'broad'; c = [0.86, 0.62, 0.7]; } else if (!t || !TALL.has(t)) return;
  else if (autumnAt(x, z) > hash2(wi * 5 + 1, wj * 3 - 7)) { const q = hash2(wi * 7, wj * 3 + 1); t = 'broad'; c = q < 0.45 ? [0.62, 0.24, 0.1] : q < 0.75 ? [0.72, 0.4, 0.12] : [0.74, 0.56, 0.18]; }
  else { if (winterAt(x, z) > 0.3) t = 'snowpine'; c = LOOK[t] || LOOK.broad; }
  const m = (b === 'forest' && !CONE.has(t) ? woodTone(x, z)[1] : 1) * (0.8 + 0.4 * hash2(wi * 3, wj * 5)), warm = (hash2(wi + 9, wj * 3) - 0.5) * 0.16;
  out.push(x + (hash2(wi, wj * 5 + 9) - 0.5) * 3, s.h - 0.4, z + (hash2(wi * 11 + 3, wj) - 0.5) * 3, (0.75 + rr * 0.6) * WIDER * (t === 'jungle' ? 1.35 : CONE.has(t) ? 1.1 : 1), rr * 6.283, CONE.has(t) ? 1 : 0, c[0] * m * (1 + warm), c[1] * m, c[2] * m * (1 - warm));
}

export function createBake() {
  const half = THREE.DataUtils.toHalfFloat, C = new Uint8Array(N * N * 4), H = new Uint16Array(N * N).fill(half(-6));
  const tex = (a, f, t) => { const q = new THREE.DataTexture(a, N, N, f, t); q.wrapS = q.wrapT = THREE.RepeatWrapping; q.minFilter = q.magFilter = THREE.LinearFilter; q.generateMipmaps = false; q.needsUpdate = true; return q; };
  const colour = tex(C, THREE.RGBAFormat, THREE.UnsignedByteType), height = tex(H, THREE.RedFormat, THREE.HalfFloatType);
  const have = new Array(SIDE * SIDE).fill(null), trees = new Map(), c = [0, 0, 0]; let want = [], at = null, job = null, dirty = 0, since = 0;
  function plan(x, z) {
    const ci = Math.round(x / CHUNK), cj = Math.round(z / CHUNK); if (at && at[0] === ci && at[1] === cj) return; at = [ci, cj]; want = [];
    for (let j = cj - SIDE / 2; j < cj + SIDE / 2; j++) for (let i = ci - SIDE / 2; i < ci + SIDE / 2; i++) { const k = i + ',' + j; if (have[wrap(j, SIDE) * SIDE + wrap(i, SIDE)] !== k) want.push([i, j, Math.hypot(i + 0.5 - ci, j + 0.5 - cj)]); }
    want.sort((a, b) => b[2] - a[2]); // (the nearest first, from the end)
  }
  /** one square of the ground, a row at a time */
  function* square(ci, cj) {
    const out = [];
    for (let j = 0; j < SQ; j++) {
      for (let i = 0; i < SQ; i++) {
        const wi = ci * SQ + i, wj = cj * SQ + j, x = (wi + 0.5) * CELL, z = (wj + 0.5) * CELL, s = sample(x, z), b = biome(s), k = wrap(wj, N) * N + wrap(wi, N), dry = s.salt || s.fire > 0.5;
        const wd = s.bed > 0.3 || s.h < 0.1 ? null : s.bloom > 0.5 ? (groveAt(x, z) > 0.35 ? CHERRY : null) : WOOD[b], tone = wd && b === 'forest' && wd !== CHERRY ? woodTone(x, z) : null;
        groundColor(s, x, z, c, CELL); for (let q = 0; q < 3; q++) C[k * 4 + q] = 255 * Math.min(1, Math.max(0, wd ? c[q] * 0.25 + wd[q] * 0.8 * (tone ? tone[q] : 1) : c[q] * 0.92)); C[k * 4 + 3] = wd ? 255 : 0;
        H[k] = half(Math.max(dry ? 0.4 : -9, s.h)); tree(wi, wj, x, z, s, b, out);
      }
      if (j % 3 === 2) yield;
    }
    const slot = wrap(cj, SIDE) * SIDE + wrap(ci, SIDE); if (have[slot]) trees.delete(have[slot]); have[slot] = ci + ',' + cj; trees.set(have[slot], out); dirty++;
  }
  return {
    colour, height, trees,
    get waiting() { return want.length + (job ? 1 : 0); },
    /** ms: how long it may work now. The pictures go up to the graphics card a few times a second at most, and once at the end */
    update(x, z, ms, dt) {
      plan(x, z); const t0 = performance.now(); since += dt;
      while (performance.now() - t0 < ms) { if (!job) { const q = want.pop(); if (!q) break; job = square(q[0], q[1]); } if (job.next().done) job = null; }
      if (dirty && (since > 0.7 || !this.waiting)) { dirty = 0; since = 0; colour.needsUpdate = height.needsUpdate = true; }
    },
  };
}
