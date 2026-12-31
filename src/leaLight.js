// The hills' own shadows in the great meadows (greatMeadows.js). The sun's shadow maps reach some forty metres; past that a hill threw no
// shadow, and with the sun low, when folded land is at its best, the far side of every fold lay as bright as the ground before it. So the lie
// of the land about you is kept as a grid of heights, and from it is worked out, a strip at a time, how much sun each place gets past the
// hills and past the firs. All that is drawn with the sun's light looks it up (airlight.js uLeaL, uLeaMap; farland.js), and nothing does
// anywhere else. The sun creeps; so does this: a picture is made, then the next, and what is seen passes from one to the other.
import { AIR, LEA_N as N } from './airlight.js';
import { land } from './world.js';
import { greatMeadowAt, makeLea, firsIn } from './greatMeadows.js';

export const CELL = 8, SPAN = N * CELL; // m
const NEXT = 2.6; // s: from one picture to the next (the sun goes on a degree or so)
const LM = makeLea();
/** the ground's height, the quick way where it is all meadow */
export const layAt = (x, z) => { const M = greatMeadowAt(x, z, 0, LM); return M.k >= 1 ? M.h : land(x, z).h; };
const CANOPY = 11; // m: a wood's trees, as one tall cover

export function createLeaLight() {
  const H = new Float32Array(N * N), T = new Float32Array(N * N), W = new Float32Array(N * N), at = new Int32Array(N * N).fill(1 << 30); // (heights; the firs' tops over them; which cell of the world each holds)
  const L = AIR.uLeaL.value, tex = AIR.uLeaMap.value, px = tex.image.data, next = new Uint8Array(N * N * 2);
  L.x = 1 / SPAN;
  let row = 0, holes = N * N, firAt = '', ci = 1e9, cj = 1e9, k = 0, strip = -1, sun = [0, 1, 0], since = 0, shown = 0, on = false;
  const idx = (i, j) => ((j % N + N) % N) * N + ((i % N + N) % N);
  /** the heights of what has newly come within reach, for ms */
  function fill(ms) {
    const t0 = performance.now(), i0 = ci - N / 2, j0 = cj - N / 2;
    for (let n = 0; n < N && holes; n++) {
      const j = j0 + row; row = (row + 1) % N;
      for (let i = i0; i < i0 + N; i++) {
        const q = idx(i, j), key = (i * 7919 + j) | 0; if (at[q] === key) continue;
        at[q] = key; T[q] = 0; holes--; H[q] = layAt((i + 0.5) * CELL, (j + 0.5) * CELL); W[q] = LM.wood > 0.5 ? CANOPY : 0;
      }
      if (performance.now() - t0 > ms) break;
    }
  }
  function count() { let n = 0; const i0 = ci - N / 2, j0 = cj - N / 2; for (let j = j0; j < j0 + N; j++) for (let i = i0; i < i0 + N; i++) if (at[idx(i, j)] !== ((i * 7919 + j) | 0)) n++; return n; }
  function plantFirs() { // (a group of them stands as one tall lump)
    T.set(W); const x0 = (ci - N / 2) * CELL, z0 = (cj - N / 2) * CELL;
    for (const [x, z, s] of firsIn(x0, z0, x0 + SPAN, z0 + SPAN, [], true)) { const q = idx(Math.floor(x / CELL), Math.floor(z / CELL)); T[q] = Math.max(T[q], 10 + 7 * s); }
  }
  /** how much sun reaches the cells of row j, past the hills and past the firs */
  function shine(j0) {
    const [sx, sy, sz] = sun, l = Math.hypot(sx, sz) || 1e-4, ux = sx / l, uz = sz / l, tan = sy / l;
    for (let i0 = 0; i0 < N; i0++) {
      const q0 = j0 * N + i0, h0 = H[q0] + 0.3; let hill = 1, fir = 1;
      if (tan < 1.7) for (let n = 0, d = 11; n < 22; n++, d *= 1.17) {
        const fx = i0 + (ux * d) / CELL, fz = j0 + (uz * d) / CELL, i = Math.floor(fx), j = Math.floor(fz), a = fx - i, b = fz - j;
        const q00 = idx(i, j), q10 = idx(i + 1, j), q01 = idx(i, j + 1), q11 = idx(i + 1, j + 1), w00 = (1 - a) * (1 - b), w10 = a * (1 - b), w01 = (1 - a) * b, w11 = a * b;
        const h = H[q00] * w00 + H[q10] * w10 + H[q01] * w01 + H[q11] * w11, ray = h0 + d * tan, pen = 0.6 + d * 0.022;
        const v = (ray - h) / pen + 0.5; if (v < hill) hill = v;
        const t = T[q00] * w00 + T[q10] * w10 + T[q01] * w01 + T[q11] * w11; if (t > 0.5) { const f = (ray - h - t) / (pen + 1.6) + 0.5; if (f < fir) fir = f; }
        if (hill <= 0 || ray > h0 + 70) break;
      }
      next[q0 * 2] = Math.max(0, Math.min(1, hill)) * 255; next[q0 * 2 + 1] = 255 * (0.12 + 0.88 * Math.max(0, Math.min(1, fir)));
    }
  }
  return {
    /** testing aid */ get state() { return { holes, k, strip, on: L.w }; },
    /** x, z: where you are; near: 0..1 how much of a meadow is about; dir: toward the sun or the moon; dt: s */
    update(dt, x, z, near, dir, ms = 0.7) {
      if (near <= 0.001) { if (on) { on = false; L.w = 0; k = 0; shown = 0; strip = -1; } return; }
      on = true;
      const i = Math.round(x / CELL), j = Math.round(z / CELL);
      if (Math.abs(i - ci) > 5 || Math.abs(j - cj) > 5) { ci = i; cj = j; holes = count(); }
      if (holes) { fill(ms); if (shown < 1) return; }
      const key = Math.round(ci / 12) + ',' + Math.round(cj / 12); if (key !== firAt) { firAt = key; plantFirs(); }
      // the next picture, some rows a frame; and once it is there it takes over, slowly
      if (strip < 0 && (shown < 2 || since >= NEXT)) {
        const [a, b, c] = sun, far = a * dir.x + b * dir.y + c * dir.z < 0.99; sun = [dir.x, dir.y, dir.z]; strip = 0; if (far && shown > 1) shown = 1; // (another hour altogether: no slow passing over)
      }
      const t0 = performance.now(); while (strip >= 0 && strip < N) { shine(strip++); if (performance.now() - t0 > ms) break; }
      since += dt; L.y = Math.min(1, since / (NEXT * 0.96));
      if (strip === N && (L.y >= 1 || shown < 2)) {
        for (let q = 0; q < N * N; q++) { px[q * 4] = shown ? px[q * 4 + 1] : next[q * 2]; px[q * 4 + 1] = next[q * 2]; px[q * 4 + 2] = shown ? px[q * 4 + 3] : next[q * 2 + 1]; px[q * 4 + 3] = next[q * 2 + 1]; }
        if (shown < 2) for (let q = 0; q < N * N; q++) { px[q * 4] = px[q * 4 + 1]; px[q * 4 + 2] = px[q * 4 + 3]; }
        tex.needsUpdate = true; since = 0; L.y = 0; strip = -1; shown = 2;
      }
      k += ((shown ? near : 0) - k) * Math.min(1, dt * 1.5); L.w = k;
    },
  };
}
