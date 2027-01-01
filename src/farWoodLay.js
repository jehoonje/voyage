// One block of far wood: every tall tree on it, exactly as chunks.js would plant it there (growth.js), as the numbers its picture
// is drawn from. Worked out in a worker (farWoodWorker.js); a generator, so that without one it can be done a little a frame.
import { grow, palmLean, LEANS, treeSize, treelineK, pineHeightShade, palmShade } from './growth.js';
import { treeStretch, treeGirth } from './forestry.js';
import { sample } from './world.js';
import { TINT } from './vegPick.js';
import { KINDS, BLOCK, inTry } from './farWoodAt.js';

const LEAF = { snowpine: 'pine', pohutukawa: 'broad', cabbage: 'palm', datepalm: 'palm' }; // (whose colours its leaves wear: vegetation.js TYPES)
const ground = (x, z) => sample(x, z).h;

/** { i, j, n, at: x y z height ×n, how: turn, kind, width ×n, lean: x z ×n, tint: rgb ×n (bytes, 128: 1), y0, y1, kinds } */
export function* layBlock(i, j) {
  const at = [], how = [], lean = [], tint = [], kinds = new Set(); let y0 = 1e9, y1 = -1e9;
  for (let b = 0; b < BLOCK; b++) for (let a = 0; a < BLOCK; a++) {
    const cx = i * BLOCK + a, cz = j * BLOCK + b, { lists, seaward } = yield* grow(cx, cz, 0, undefined, undefined, true);
    for (const t in lists) {
      const k = KINDS.indexOf(t), L = lists[t]; if (k < 0) continue; kinds.add(k);
      for (let o = 0; o < L.length; o += 6) {
        const x = L[o], y = L[o + 1], z = L[o + 2], rr = L[o + 3]; if (!inTry(x, z)) continue;
        const sc = treeSize(t, rr, y), h = sc * treeStretch(rr, t), w = sc * treeGirth(rr, t);
        let l = 0, d = 0; if (LEANS.has(t)) { [l, d] = palmLean(t, rr, x, z, ground, seaward); const q = treelineK(t, y); if (q > 0 && q * 0.17 > l) { l = q * 0.17; d = (((rr * 6.17) % 1) - 0.5) * 0.7; } } // (as chunks.js leans them)
        at.push(x, y, z, h); how.push(rr * 6.283, k, w); lean.push(Math.sin(l) * Math.cos(d), Math.sin(l) * Math.sin(d));
        // its leaves' own green (chunks.js gives the real ones the same)
        const key = LEAF[t] || t, T = TINT[key], v = 0.82 + rr * 0.36, hue = key !== 'palm' && t !== 'snowpine' ? ((rr * 13.37) % 1) - 0.5 : 0, c = [T[0] * v * (1 + 0.16 * hue), T[1] * (0.9 + rr * 0.2), T[2] * v * (1 - 0.22 * hue)];
        const m = t === 'pine' ? pineHeightShade(y) : key === 'palm' ? palmShade(rr) : null;
        for (let q = 0; q < 3; q++) tint.push(Math.min(255, Math.round(c[q] * (m ? m[q] : 1) * 128)));
        if (y < y0) y0 = y; if (y + 14 * h > y1) y1 = y + 14 * h;
      }
    }
    yield;
  }
  return { i, j, n: at.length / 4, at: new Float32Array(at), how: new Float32Array(how), lean: new Float32Array(lean), tint: new Uint8Array(tint), y0, y1, kinds: [...kinds] };
}
